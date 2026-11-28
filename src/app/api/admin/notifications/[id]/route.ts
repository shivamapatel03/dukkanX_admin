import { eq, desc } from "drizzle-orm";
import { getDb } from "@/server/db";
import { notificationCampaigns, notificationRecipients, shopOwners } from "@/server/db/schema";
import { apiOk, ApiError, handleApiError, requireAdmin } from "@/server/auth/guards";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdmin(request, "notifications.read");
    const { id } = await context.params;
    const db = getDb();

    const [campaign] = await db
      .select()
      .from(notificationCampaigns)
      .where(eq(notificationCampaigns.id, id))
      .limit(1);

    if (!campaign) {
      throw new ApiError(404, "CAMPAIGN_NOT_FOUND", "Notification campaign not found");
    }

    const recipients = await db
      .select({
        id: notificationRecipients.id,
        ownerId: notificationRecipients.ownerId,
        ownerCode: shopOwners.ownerCode,
        ownerName: shopOwners.fullName,
        deliveryStatus: notificationRecipients.deliveryStatus,
        fcmMessageId: notificationRecipients.fcmMessageId,
        errorMessage: notificationRecipients.errorMessage,
        isRead: notificationRecipients.isRead,
        sentAt: notificationRecipients.sentAt,
      })
      .from(notificationRecipients)
      .innerJoin(shopOwners, eq(notificationRecipients.ownerId, shopOwners.id))
      .where(eq(notificationRecipients.campaignId, id))
      .orderBy(desc(notificationRecipients.createdAt))
      .limit(200);

    return apiOk({ campaign, recipients });
  } catch (error) {
    return handleApiError(error);
  }
}
