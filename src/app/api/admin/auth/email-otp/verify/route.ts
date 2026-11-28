import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/server/db";
import { adminPasswordResets, adminSessions, adminUsers } from "@/server/db/schema";
import { adminVerifyEmailOtpSchema } from "@/server/validators/schemas";
import {
  generateRandomToken,
  sha256,
  signAdminAccessToken,
  verifyAdminMfaPendingToken,
} from "@/server/auth/crypto";
import { ApiError, attachAdminAuthCookies, handleApiError } from "@/server/auth/guards";
import { getClientIp } from "@/server/auth/rate-limit";
import { recordAdminAuditLog } from "@/server/services/audit";
import { verifyAdminEmailOtpCode } from "@/server/services/admin-email-otp.service";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const input = adminVerifyEmailOtpSchema.parse(body);
    const ip = getClientIp(request);

    let targetEmail = input.email?.toLowerCase().trim() || "";
    if (input.mfaToken) {
      const pending = await verifyAdminMfaPendingToken(input.mfaToken);
      targetEmail = pending.email.toLowerCase().trim();
    }

    if (!targetEmail) {
      throw new ApiError(400, "EMAIL_REQUIRED", "Administrator email or challenge token is required");
    }

    const verified = await verifyAdminEmailOtpCode({
      email: targetEmail,
      code: input.code,
      purpose: input.purpose,
      request,
    });

    const db = getDb();
    const now = new Date();

    if (input.purpose === "reset_password") {
      const resetToken = generateRandomToken(32);
      await db.insert(adminPasswordResets).values({
        adminUserId: verified.user.id,
        tokenHash: sha256(resetToken),
        expiresAt: new Date(now.getTime() + 15 * 60 * 1000),
      });

      await recordAdminAuditLog({
        adminUserId: verified.user.id,
        actorEmail: verified.user.email,
        actionType: "admin_email_otp_reset_verified",
        targetType: "admin_auth",
        summary: `Verified Email OTP for password reset (${verified.user.email})`,
        request,
      });

      return NextResponse.json({
        success: true,
        data: { resetToken },
      });
    }

    const accessToken = await signAdminAccessToken({
      sub: verified.user.id,
      email: verified.user.email,
      roleSlug: verified.role.slug,
      permissions: verified.permissions,
    });

    const refreshToken = generateRandomToken(36);
    await db.insert(adminSessions).values({
      adminUserId: verified.user.id,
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
      .where(eq(adminUsers.id, verified.user.id));

    await recordAdminAuditLog({
      adminUserId: verified.user.id,
      actorEmail: verified.user.email,
      actionType: "admin_login_success",
      targetType: "admin_auth",
      summary: `Administrator ${verified.user.email} signed in via Email OTP (${input.purpose})`,
      request,
    });

    const res = NextResponse.json({
      success: true,
      data: {
        admin: {
          id: verified.user.id,
          email: verified.user.email,
          fullName: verified.user.fullName,
          roleSlug: verified.role.slug,
          roleName: verified.role.name,
          permissions: verified.permissions,
          mfaEnabled: verified.user.mfaEnabled,
          emailOtpEnabled: verified.user.emailOtpEnabled,
        },
      },
    });
    attachAdminAuthCookies(res, accessToken, refreshToken);
    return res;
  } catch (error) {
    return handleApiError(error);
  }
}
