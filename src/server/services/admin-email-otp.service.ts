import crypto from "crypto";
import { and, desc, eq, isNull } from "drizzle-orm";
import { getDb } from "@/server/db";
import {
  adminEmailOtps,
  adminPermissions,
  adminRoles,
  adminUsers,
} from "@/server/db/schema";
import { generateNumericOtp, sha256 } from "@/server/auth/crypto";
import { checkRateLimit } from "@/server/auth/rate-limit";
import { ApiError } from "@/server/auth/guards";
import { sendTransactionalEmail } from "@/server/integrations/email";
import { recordAdminAuditLog } from "./audit";

export type AdminEmailOtpPurpose = "login" | "mfa_2fa" | "reset_password" | "enable_2fa";

export function maskEmailAddress(email: string): string {
  const [local, domain] = email.split("@");
  if (!local || !domain) return email;
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}***@${domain}`;
}

export async function dispatchAdminEmailOtp(params: {
  email: string;
  purpose: AdminEmailOtpPurpose;
  ipAddress: string;
  request?: Request;
}) {
  const normalizedEmail = params.email.toLowerCase().trim();

  const emailRate = checkRateLimit(`admin-email-otp:${normalizedEmail}`, 5, 10 * 60 * 1000);
  if (!emailRate.allowed) {
    throw new ApiError(
      429,
      "EMAIL_OTP_RATE_LIMITED",
      `Too many email OTP requests. Try again in ${emailRate.retryAfterSeconds}s.`
    );
  }

  const ipRate = checkRateLimit(`admin-email-otp:ip:${params.ipAddress}`, 15, 10 * 60 * 1000);
  if (!ipRate.allowed) {
    throw new ApiError(
      429,
      "RATE_LIMITED",
      `Too many requests from this IP. Try again in ${ipRate.retryAfterSeconds}s.`
    );
  }

  const db = getDb();
  const [user] = await db
    .select()
    .from(adminUsers)
    .where(and(eq(adminUsers.email, normalizedEmail), isNull(adminUsers.deletedAt)))
    .limit(1);

  if (!user || !user.isActive) {
    // Return uniform response for direct login/reset to prevent email enumeration
    return {
      dispatched: true,
      maskedEmail: maskEmailAddress(normalizedEmail),
      expiresInSeconds: 300,
      resendAvailableInSeconds: 30,
      provider: "smtp",
    };
  }

  const [latest] = await db
    .select()
    .from(adminEmailOtps)
    .where(
      and(
        eq(adminEmailOtps.adminUserId, user.id),
        eq(adminEmailOtps.purpose, params.purpose),
        isNull(adminEmailOtps.verifiedAt)
      )
    )
    .orderBy(desc(adminEmailOtps.createdAt))
    .limit(1);

  if (latest) {
    const elapsedMs = Date.now() - latest.createdAt.getTime();
    if (elapsedMs < 30_000) {
      const waitSeconds = Math.ceil((30_000 - elapsedMs) / 1000);
      throw new ApiError(
        429,
        "OTP_RESEND_COOLDOWN",
        `Please wait ${waitSeconds}s before requesting another Email OTP.`
      );
    }
  }

  const otp = generateNumericOtp(6);
  const otpHash = sha256(`${user.id}:${params.purpose}:${otp}`);
  const expiresAt = new Date(Date.now() + 5 * 60 * 1000);

  await db.insert(adminEmailOtps).values({
    adminUserId: user.id,
    email: user.email,
    otpHash,
    purpose: params.purpose,
    attempts: 0,
    maxAttempts: 5,
    expiresAt,
    ipAddress: params.ipAddress,
  });

  const actionLabel =
    params.purpose === "reset_password"
      ? "password reset"
      : params.purpose === "enable_2fa"
        ? "Email OTP 2FA activation"
        : "Super Admin sign-in";

  const mailResult = await sendTransactionalEmail({
    to: user.email,
    subject: `DukaanX Admin Verification Code: ${otp}`,
    purpose: "admin_email_otp",
    adminUserId: user.id,
    text: `Hello ${user.fullName},\n\nYour 6-digit DukaanX Super Admin verification OTP for ${actionLabel} is: ${otp}\n\nThis code expires in 5 minutes. Do not share it with anyone.\n\nRequest IP: ${params.ipAddress}`,
    html: `<div style="font-family:Inter,Arial,sans-serif;background:#050900;color:#ffffff;padding:24px;border-radius:12px;border:1px solid #303030;">
      <div style="font-size:16px;font-weight:700;color:#A3F45B;">DukaanX Super Admin</div>
      <p style="color:#A5A5A5;font-size:13px;">Hello ${user.fullName},</p>
      <p style="font-size:14px;">Your verification code for <strong>${actionLabel}</strong> is:</p>
      <div style="font-size:28px;font-weight:700;letter-spacing:6px;color:#A3F45B;background:#151515;border:1px solid #303030;padding:14px 20px;border-radius:8px;display:inline-block;margin:8px 0;">${otp}</div>
      <p style="color:#A5A5A5;font-size:12px;">Valid for 5 minutes. Never share this code with anyone.</p>
    </div>`,
  });

  await recordAdminAuditLog({
    adminUserId: user.id,
    actorEmail: user.email,
    actionType: "admin_email_otp_sent",
    targetType: "admin_auth",
    summary: `Dispatched Email OTP (${params.purpose}) via ${mailResult.provider}`,
    request: params.request,
  });

  return {
    dispatched: true,
    maskedEmail: maskEmailAddress(user.email),
    expiresInSeconds: 300,
    resendAvailableInSeconds: 30,
    provider: mailResult.provider,
  };
}

export async function verifyAdminEmailOtpCode(params: {
  email: string;
  code: string;
  purpose: AdminEmailOtpPurpose;
  request?: Request;
}) {
  const normalizedEmail = params.email.toLowerCase().trim();
  const db = getDb();
  const now = new Date();

  const [userRow] = await db
    .select({ user: adminUsers, role: adminRoles })
    .from(adminUsers)
    .innerJoin(adminRoles, eq(adminUsers.roleId, adminRoles.id))
    .where(and(eq(adminUsers.email, normalizedEmail), isNull(adminUsers.deletedAt)))
    .limit(1);

  if (!userRow || !userRow.user.isActive) {
    throw new ApiError(401, "INVALID_OTP", "Invalid or expired verification code");
  }

  const { user, role } = userRow;

  const [otpRow] = await db
    .select()
    .from(adminEmailOtps)
    .where(
      and(
        eq(adminEmailOtps.adminUserId, user.id),
        eq(adminEmailOtps.purpose, params.purpose),
        isNull(adminEmailOtps.verifiedAt)
      )
    )
    .orderBy(desc(adminEmailOtps.createdAt))
    .limit(1);

  if (!otpRow) {
    throw new ApiError(400, "OTP_NOT_FOUND", "No pending Email OTP found. Request a new code.");
  }

  if (otpRow.expiresAt.getTime() <= now.getTime()) {
    throw new ApiError(400, "OTP_EXPIRED", "Email OTP has expired. Please request a new code.");
  }

  if (otpRow.attempts >= otpRow.maxAttempts) {
    throw new ApiError(
      429,
      "OTP_MAX_ATTEMPTS",
      "Maximum Email OTP attempts exceeded. Request a new code."
    );
  }

  const submittedHash = sha256(`${user.id}:${params.purpose}:${params.code.trim()}`);
  const match = crypto.timingSafeEqual(
    Buffer.from(submittedHash, "utf8"),
    Buffer.from(otpRow.otpHash, "utf8")
  );

  if (!match) {
    await db
      .update(adminEmailOtps)
      .set({ attempts: otpRow.attempts + 1 })
      .where(eq(adminEmailOtps.id, otpRow.id));

    await recordAdminAuditLog({
      adminUserId: user.id,
      actorEmail: user.email,
      actionType: "admin_email_otp_failed",
      targetType: "admin_auth",
      summary: `Invalid Email OTP attempt for ${user.email} (${params.purpose})`,
      request: params.request,
    });

    const remaining = Math.max(0, otpRow.maxAttempts - (otpRow.attempts + 1));
    throw new ApiError(
      400,
      "INVALID_OTP",
      `Invalid Email OTP code. ${remaining} attempt${remaining === 1 ? "" : "s"} remaining.`
    );
  }

  await db
    .update(adminEmailOtps)
    .set({ verifiedAt: now })
    .where(eq(adminEmailOtps.id, otpRow.id));

  const perms = await db
    .select({ permission: adminPermissions.permission })
    .from(adminPermissions)
    .where(eq(adminPermissions.roleId, role.id));

  return {
    user,
    role,
    permissions: perms.map((p) => p.permission),
  };
}
