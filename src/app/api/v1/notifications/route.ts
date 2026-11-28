import { eq, desc } from "drizzle-orm";
import { getDb } from "@/server/db";
import { notificationRecipients, notificationCampaigns } from "@/server/db/schema";
import { apiOk, handleApiError, requireOwner } from "@/server/auth/guards";

export async function GET(request: Request) {
  try {
    const owner = await requireOwner(request, { allowSuspended: true });
    const db = getDb();

    const rows = await db
      .select({
        id: notificationRecipients.id,
        campaignId: notificationCampaigns.id,
        title: notificationCampaigns.title,
        message: notificationCampaigns.message,
        imageUrl: notificationCampaigns.imageUrl,
        category: notificationCampaigns.category,
        targetScreen: notificationCampaigns.targetScreen,
        isRead: notificationRecipients.isRead,
        readAt: notificationRecipients.readAt,
        sentAt: notificationRecipients.sentAt,
        createdAt: notificationRecipients.createdAt,
      })
      .from(notificationRecipients)
      .innerJoin(
        notificationCampaigns,
        eq(notificationRecipients.campaignId, notificationCampaigns.id)
      )
      .where(eq(notificationRecipients.ownerId, owner.id))
      .orderBy(desc(notificationRecipients.createdAt))
      .limit(50);

    return apiOk({
      notifications: rows.map((r) => ({
        ...r,
        readAt: r.readAt?.toISOString() ?? null,
        sentAt: r.sentAt?.toISOString() ?? null,
        createdAt: r.createdAt.toISOString(),
      })),
    });
  } catch (error) {
    return handleApiError(error);
  }
}
