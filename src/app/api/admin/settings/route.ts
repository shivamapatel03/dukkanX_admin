import { eq } from "drizzle-orm";
import { getDb } from "@/server/db";
import { appConfigurations } from "@/server/db/schema";
import { apiOk, handleApiError, requireAdmin } from "@/server/auth/guards";
import { adminSettingsUpdateSchema } from "@/server/validators/schemas";
import { getPlatformConfig } from "@/server/services/config.service";
import { getRazorpayConfigStatus } from "@/server/integrations/razorpay";
import { getFcmConfigStatus } from "@/server/integrations/fcm";
import { getOtpConfigStatus } from "@/server/integrations/otp";
import { getGoogleOAuthConfigStatus } from "@/server/integrations/google";
import { isDatabaseConfigured } from "@/server/db";
import { recordAdminAuditLog } from "@/server/services/audit";

export async function GET(request: Request) {
  try {
    await requireAdmin(request, "settings.read");
    const config = await getPlatformConfig();

    // Only masked/boolean integration status is returned; never secrets or keys
    return apiOk({
      config,
      integrations: {
        neonDatabase: { configured: isDatabaseConfigured() },
        razorpay: getRazorpayConfigStatus(),
        fcm: getFcmConfigStatus(),
        otp: getOtpConfigStatus(),
        googleOAuth: getGoogleOAuthConfigStatus(),
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const admin = await requireAdmin(request, "settings.write");
    const body = await request.json();
    const input = adminSettingsUpdateSchema.parse(body);
    const db = getDb();

    const current = await getPlatformConfig();
    const [updated] = await db
      .update(appConfigurations)
      .set({
        ...input,
        updatedByAdminId: admin.id,
        updatedAt: new Date(),
      })
      .where(eq(appConfigurations.id, current.id))
      .returning();

    await recordAdminAuditLog({
      adminUserId: admin.id,
      actorEmail: admin.email,
      actionType: "platform_settings_updated",
      targetType: "app_configuration",
      targetId: updated.id,
      summary: `Updated platform & app configuration settings`,
      details: input,
      request,
    });

    return apiOk({ config: updated });
  } catch (error) {
    return handleApiError(error);
  }
}
