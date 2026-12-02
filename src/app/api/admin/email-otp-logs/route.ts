import { desc } from "drizzle-orm";
import { getDb } from "@/server/db";
import {
  adminEmailOtps,
  emailDeliveryLogs,
  otpVerifications,
} from "@/server/db/schema";
import { ApiError, apiOk, handleApiError, requireAdmin } from "@/server/auth/guards";
import { maskEmailAddress, maskMobile } from "@/lib/utils";

export async function GET(request: Request) {
  try {
    await requireAdmin(request, "settings.read");
    const db = getDb();

    const [emailLogs, adminOtpRows, ownerOtpRows] = await Promise.all([
      db
        .select()
        .from(emailDeliveryLogs)
        .orderBy(desc(emailDeliveryLogs.createdAt))
        .limit(40),
      db
        .select({
          id: adminEmailOtps.id,
          email: adminEmailOtps.email,
          purpose: adminEmailOtps.purpose,
          attempts: adminEmailOtps.attempts,
          expiresAt: adminEmailOtps.expiresAt,
          verifiedAt: adminEmailOtps.verifiedAt,
          ipAddress: adminEmailOtps.ipAddress,
          createdAt: adminEmailOtps.createdAt,
        })
        .from(adminEmailOtps)
        .orderBy(desc(adminEmailOtps.createdAt))
        .limit(30),
      db
        .select({
          id: otpVerifications.id,
          channel: otpVerifications.channel,
          fullMobile: otpVerifications.fullMobile,
          email: otpVerifications.email,
          purpose: otpVerifications.purpose,
          attempts: otpVerifications.attempts,
          resendCount: otpVerifications.resendCount,
          expiresAt: otpVerifications.expiresAt,
          verifiedAt: otpVerifications.verifiedAt,
          createdAt: otpVerifications.createdAt,
        })
        .from(otpVerifications)
        .orderBy(desc(otpVerifications.createdAt))
        .limit(40),
    ]);

    return apiOk({
      emailLogs,
      adminEmailOtps: adminOtpRows.map((row) => ({
        ...row,
        maskedEmail: maskEmailAddress(row.email),
      })),
      mobileOtpVerifications: ownerOtpRows.map((row) => ({
        id: row.id,
        channel: row.channel,
        maskedMobile: row.fullMobile
          ? maskMobile(row.fullMobile)
          : row.email
            ? maskEmailAddress(row.email)
            : "—",
        purpose: row.purpose,
        attempts: row.attempts,
        resendCount: row.resendCount,
        verified: Boolean(row.verifiedAt),
        expiresAt: row.expiresAt.toISOString(),
        verifiedAt: row.verifiedAt?.toISOString() ?? null,
        createdAt: row.createdAt.toISOString(),
      })),
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST() {
  return handleApiError(
    new ApiError(
      410,
      "SMTP_REMOVED",
      "SMTP email testing has been removed. DukaanX uses Twilio Verify SMS OTP and Google OAuth."
    )
  );
}
