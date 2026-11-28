import { eq } from "drizzle-orm";
import { getDb } from "@/server/db";
import { adminUsers } from "@/server/db/schema";
import { apiOk, handleApiError, requireAdmin } from "@/server/auth/guards";
import { adminToggleEmailOtpSchema } from "@/server/validators/schemas";
import { recordAdminAuditLog } from "@/server/services/audit";

export async function POST(request: Request) {
  try {
    const admin = await requireAdmin(request);
    const body = await request.json();
    const input = adminToggleEmailOtpSchema.parse(body);
    const db = getDb();

    await db
      .update(adminUsers)
      .set({ emailOtpEnabled: input.enabled, updatedAt: new Date() })
      .where(eq(adminUsers.id, admin.id));

    await recordAdminAuditLog({
      adminUserId: admin.id,
      actorEmail: admin.email,
      actionType: input.enabled ? "admin_email_otp_enabled" : "admin_email_otp_disabled",
      targetType: "admin_user",
      targetId: admin.id,
      summary: `${input.enabled ? "Enabled" : "Disabled"} Email OTP 2FA for ${admin.email}`,
      request,
    });

    return apiOk({ emailOtpEnabled: input.enabled });
  } catch (error) {
    return handleApiError(error);
  }
}
