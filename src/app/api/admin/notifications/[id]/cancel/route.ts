import { eq } from "drizzle-orm";
import { getDb } from "@/server/db";
import { notificationCampaigns } from "@/server/db/schema";
import { apiOk, ApiError, handleApiError, requireAdmin } from "@/server/auth/guards";
import { recordAdminAuditLog } from "@/server/services/audit";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdmin(request, "notifications.send");
    const { id } = await context.params;
    const db = getDb();

    const [existing] = await db
      .select()
      .from(notificationCampaigns)
      .where(eq(notificationCampaigns.id, id))
      .limit(1);

    if (!existing) {
      throw new ApiError(404, "CAMPAIGN_NOT_FOUND", "Notification campaign not found");
    }
    if (existing.status !== "scheduled") {
      throw new ApiError(400, "CANNOT_CANCEL", "Only scheduled campaigns can be cancelled");
    }

    const [updated] = await db
      .update(notificationCampaigns)
      .set({ status: "cancelled", updatedAt: new Date() })
      .where(eq(notificationCampaigns.id, id))
      .returning();

    await recordAdminAuditLog({
      adminUserId: admin.id,
      actorEmail: admin.email,
      actionType: "notification_cancelled",
      targetType: "notification_campaign",
      targetId: id,
      summary: `Cancelled scheduled notification "${existing.title}"`,
      request,
    });

    return apiOk({ campaign: updated });
  } catch (error) {
    return handleApiError(error);
  }
}
