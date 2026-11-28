import { desc } from "drizzle-orm";
import { getDb } from "@/server/db";
import { adminEmailOtps, emailDeliveryLogs, otpVerifications } from "@/server/db/schema";
import { apiOk, handleApiError, requireAdmin } from "@/server/auth/guards";
import { adminTestEmailSchema } from "@/server/validators/schemas";
import { sendTransactionalEmail } from "@/server/integrations/email";
import { recordAdminAuditLog } from "@/server/services/audit";
import { maskEmailAddress } from "@/server/services/admin-email-otp.service";
import { maskMobile } from "@/lib/utils";

export async function GET(request: Request) {
  try {
    await requireAdmin(request, "settings.read");
    const db = getDb();

    const [emailLogs, adminOtpRows, mobileOtpRows] = await Promise.all([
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
        .limit(30),
    ]);

    return apiOk({
      emailLogs,
      adminEmailOtps: adminOtpRows.map((row) => ({
        ...row,
        maskedEmail: maskEmailAddress(row.email),
      })),
      mobileOtpVerifications: mobileOtpRows.map((row) => ({
        id: row.id,
        channel: row.channel,
        maskedMobile:
          row.channel === "email" && row.email
            ? maskEmailAddress(row.email)
            : maskMobile(row.fullMobile),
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

export async function POST(request: Request) {
  try {
    const admin = await requireAdmin(request, "settings.write");
    const body = await request.json();
    const input = adminTestEmailSchema.parse(body);

    const result = await sendTransactionalEmail({
      to: input.to,
      subject: "DukaanX Super Admin — SMTP Configuration Test",
      purpose: "test_email",
      adminUserId: admin.id,
      text: `Hello,\n\nThis is a test email from your DukaanX Super Admin backend confirming email delivery is working cleanly.\nTriggered by: ${admin.email}`,
    });

    await recordAdminAuditLog({
      adminUserId: admin.id,
      actorEmail: admin.email,
      actionType: "admin_test_email_sent",
      targetType: "email_configuration",
      summary: `Sent test email to ${input.to} via ${result.provider}`,
      request,
    });

    return apiOk(result);
  } catch (error) {
    return handleApiError(error);
  }
}
