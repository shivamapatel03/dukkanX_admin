import { eq } from "drizzle-orm";
import { getDb } from "@/server/db";
import { websiteAnnouncementSettings } from "@/server/db/schema";
import { apiOk, handleApiError, requireAdmin } from "@/server/auth/guards";
import { adminWebsiteAnnouncementSettingsSchema } from "@/server/validators/schemas";
import { recordAdminAuditLog } from "@/server/services/audit";
import { getOrCreateWebsiteAnnouncementSettings } from "@/server/services/website-announcement.service";

export const dynamic = "force-dynamic";

export async function PATCH(request: Request) {
  try {
    const admin = await requireAdmin(request, "notifications.send");
    const body = await request.json();
    const input = adminWebsiteAnnouncementSettingsSchema.parse(body);
    const db = getDb();

    const current = await getOrCreateWebsiteAnnouncementSettings();
    const [updated] = await db
      .update(websiteAnnouncementSettings)
      .set({
        ...input,
        updatedByAdminId: admin.id,
        updatedAt: new Date(),
      })
      .where(eq(websiteAnnouncementSettings.id, current.id))
      .returning();

    await recordAdminAuditLog({
      adminUserId: admin.id,
      actorEmail: admin.email,
      actionType: "website_announcement_settings_updated",
      targetType: "website_announcement_settings",
      targetId: updated.id,
      summary: `Updated dukkanweb announcement page & popup settings`,
      details: input,
      request,
    });

    return apiOk({ settings: updated });
  } catch (error) {
    return handleApiError(error);
  }
}
