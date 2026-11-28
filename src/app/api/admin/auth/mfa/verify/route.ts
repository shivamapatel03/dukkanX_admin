import { NextResponse } from "next/server";
import { eq, and, isNull } from "drizzle-orm";
import { getDb } from "@/server/db";
import { adminUsers, adminRoles, adminPermissions, adminSessions } from "@/server/db/schema";
import { adminMfaVerifySchema } from "@/server/validators/schemas";
import {
  verifyAdminMfaPendingToken,
  verifyTotpCode,
  signAdminAccessToken,
  generateRandomToken,
  sha256,
} from "@/server/auth/crypto";
import { ApiError, attachAdminAuthCookies, handleApiError } from "@/server/auth/guards";
import { checkRateLimit, getClientIp } from "@/server/auth/rate-limit";
import { recordAdminAuditLog } from "@/server/services/audit";

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    const rate = checkRateLimit(`admin-mfa:${ip}`, 10, 10 * 60 * 1000);
    if (!rate.allowed) {
      throw new ApiError(429, "RATE_LIMITED", "Too many MFA attempts. Try again shortly.");
    }

    const body = await request.json();
    const input = adminMfaVerifySchema.parse(body);

    const pending = await verifyAdminMfaPendingToken(input.mfaToken);
    const db = getDb();
    const now = new Date();

    const [userRow] = await db
      .select({ user: adminUsers, role: adminRoles })
      .from(adminUsers)
      .innerJoin(adminRoles, eq(adminUsers.roleId, adminRoles.id))
      .where(and(eq(adminUsers.id, pending.sub), isNull(adminUsers.deletedAt)))
      .limit(1);

    if (!userRow || !userRow.user.isActive || !userRow.user.mfaSecret) {
      throw new ApiError(401, "INVALID_MFA_STATE", "MFA session is invalid");
    }

    const validCode = verifyTotpCode(userRow.user.mfaSecret, input.code);
    if (!validCode) {
      await recordAdminAuditLog({
        adminUserId: userRow.user.id,
        actorEmail: userRow.user.email,
        actionType: "admin_mfa_failed",
        targetType: "admin_auth",
        summary: `Invalid MFA TOTP code entered by ${userRow.user.email}`,
        request,
      });
      throw new ApiError(401, "INVALID_MFA_CODE", "Invalid 6-digit authenticator code");
    }

    const perms = await db
      .select({ permission: adminPermissions.permission })
      .from(adminPermissions)
      .where(eq(adminPermissions.roleId, userRow.role.id));

    const permissionList = perms.map((p) => p.permission);
    const accessToken = await signAdminAccessToken({
      sub: userRow.user.id,
      email: userRow.user.email,
      roleSlug: userRow.role.slug,
      permissions: permissionList,
    });

    const refreshToken = generateRandomToken(36);
    await db.insert(adminSessions).values({
      adminUserId: userRow.user.id,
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
      .where(eq(adminUsers.id, userRow.user.id));

    await recordAdminAuditLog({
      adminUserId: userRow.user.id,
      actorEmail: userRow.user.email,
      actionType: "admin_login_success",
      targetType: "admin_auth",
      summary: `Administrator ${userRow.user.email} signed in with MFA`,
      request,
    });

    const res = NextResponse.json({
      success: true,
      data: {
        admin: {
          id: userRow.user.id,
          email: userRow.user.email,
          fullName: userRow.user.fullName,
          roleSlug: userRow.role.slug,
          roleName: userRow.role.name,
          permissions: permissionList,
          mfaEnabled: userRow.user.mfaEnabled,
          emailOtpEnabled: userRow.user.emailOtpEnabled,
        },
      },
    });
    attachAdminAuthCookies(res, accessToken, refreshToken);
    return res;
  } catch (error) {
    return handleApiError(error);
  }
}
