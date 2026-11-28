import { NextResponse } from "next/server";
import { eq, and, isNull } from "drizzle-orm";
import { getDb } from "@/server/db";
import { adminUsers, adminRoles, adminPermissions, adminSessions } from "@/server/db/schema";
import { adminLoginSchema } from "@/server/validators/schemas";
import {
  verifyPassword,
  signAdminAccessToken,
  signAdminMfaPendingToken,
  generateRandomToken,
  sha256,
} from "@/server/auth/crypto";
import { checkRateLimit, getClientIp, resetRateLimit } from "@/server/auth/rate-limit";
import { ApiError, attachAdminAuthCookies, handleApiError } from "@/server/auth/guards";
import { recordAdminAuditLog } from "@/server/services/audit";
import { dispatchAdminEmailOtp } from "@/server/services/admin-email-otp.service";

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    const ipRate = checkRateLimit(`admin-login:ip:${ip}`, 15, 15 * 60 * 1000);
    if (!ipRate.allowed) {
      throw new ApiError(
        429,
        "RATE_LIMITED",
        `Too many login attempts. Retry after ${ipRate.retryAfterSeconds}s.`
      );
    }

    const body = await request.json();
    const input = adminLoginSchema.parse(body);
    const email = input.email.toLowerCase().trim();

    const db = getDb();
    const now = new Date();

    const [userRow] = await db
      .select({
        user: adminUsers,
        role: adminRoles,
      })
      .from(adminUsers)
      .innerJoin(adminRoles, eq(adminUsers.roleId, adminRoles.id))
      .where(and(eq(adminUsers.email, email), isNull(adminUsers.deletedAt)))
      .limit(1);

    if (!userRow) {
      await recordAdminAuditLog({
        actorEmail: email,
        actionType: "admin_login_failed",
        targetType: "admin_auth",
        summary: `Failed admin login attempt for unknown email ${email}`,
        request,
      });
      throw new ApiError(401, "INVALID_CREDENTIALS", "Invalid email or password");
    }

    const { user, role } = userRow;

    if (!user.isActive) {
      await recordAdminAuditLog({
        adminUserId: user.id,
        actorEmail: email,
        actionType: "admin_login_failed",
        targetType: "admin_auth",
        summary: `Inactive admin account attempted login: ${email}`,
        request,
      });
      throw new ApiError(403, "ACCOUNT_DISABLED", "Administrator account is disabled");
    }

    if (user.lockedUntil && user.lockedUntil.getTime() > now.getTime()) {
      throw new ApiError(
        429,
        "ACCOUNT_LOCKED",
        "Account temporarily locked due to repeated failed attempts. Try again later."
      );
    }

    const validPassword = await verifyPassword(input.password, user.passwordHash);
    if (!validPassword) {
      const nextFailures = user.failedLoginAttempts + 1;
      const shouldLock = nextFailures >= 5;
      await db
        .update(adminUsers)
        .set({
          failedLoginAttempts: nextFailures,
          lockedUntil: shouldLock ? new Date(now.getTime() + 15 * 60 * 1000) : null,
          updatedAt: now,
        })
        .where(eq(adminUsers.id, user.id));

      await recordAdminAuditLog({
        adminUserId: user.id,
        actorEmail: email,
        actionType: "admin_login_failed",
        targetType: "admin_auth",
        summary: `Failed password attempt #${nextFailures} for ${email}`,
        details: { locked: shouldLock },
        request,
      });

      throw new ApiError(401, "INVALID_CREDENTIALS", "Invalid email or password");
    }

    // If TOTP MFA is enabled, return challenge token instead of session cookies
    if (user.mfaEnabled && user.mfaSecret) {
      const mfaToken = await signAdminMfaPendingToken(user.id, user.email);
      return NextResponse.json({
        success: true,
        data: {
          mfaRequired: true,
          mfaType: "totp",
          mfaToken,
        },
      });
    }

    // If Email OTP 2FA is enabled, dispatch 6-digit OTP to admin email and return challenge
    if (user.emailOtpEnabled) {
      const otpDispatch = await dispatchAdminEmailOtp({
        email: user.email,
        purpose: "mfa_2fa",
        ipAddress: ip,
        request,
      });
      const mfaToken = await signAdminMfaPendingToken(user.id, user.email);
      return NextResponse.json({
        success: true,
        data: {
          mfaRequired: true,
          mfaType: "email_otp",
          mfaToken,
          email: user.email,
          maskedEmail: otpDispatch.maskedEmail,
          provider: otpDispatch.provider,
        },
      });
    }

    resetRateLimit(`admin-login:ip:${ip}`);

    const perms = await db
      .select({ permission: adminPermissions.permission })
      .from(adminPermissions)
      .where(eq(adminPermissions.roleId, role.id));

    const permissionList = perms.map((p) => p.permission);
    const accessToken = await signAdminAccessToken({
      sub: user.id,
      email: user.email,
      roleSlug: role.slug,
      permissions: permissionList,
    });

    const refreshToken = generateRandomToken(36);
    await db.insert(adminSessions).values({
      adminUserId: user.id,
      refreshTokenHash: sha256(refreshToken),
      ipAddress: ip,
      userAgent: request.headers.get("user-agent") || null,
      expiresAt: new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000),
    });

    await db
      .update(adminUsers)
      .set({
        failedLoginAttempts: 0,
        lockedUntil: null,
        lastLoginAt: now,
        lastLoginIp: ip,
        updatedAt: now,
      })
      .where(eq(adminUsers.id, user.id));

    await recordAdminAuditLog({
      adminUserId: user.id,
      actorEmail: user.email,
      actionType: "admin_login_success",
      targetType: "admin_auth",
      summary: `Administrator ${user.email} (${role.name}) signed in`,
      request,
    });

    const res = NextResponse.json({
      success: true,
      data: {
        mfaRequired: false,
        admin: {
          id: user.id,
          email: user.email,
          fullName: user.fullName,
          roleSlug: role.slug,
          roleName: role.name,
          permissions: permissionList,
          mfaEnabled: user.mfaEnabled,
          emailOtpEnabled: user.emailOtpEnabled,
        },
      },
    });
    attachAdminAuthCookies(res, accessToken, refreshToken);
    return res;
  } catch (error) {
    return handleApiError(error);
  }
}
