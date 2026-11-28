import { getDb } from "@/server/db";
import { notificationCampaigns } from "@/server/db/schema";
import { apiOk, handleApiError, requireAdmin } from "@/server/auth/guards";
import { adminNotificationSchema } from "@/server/validators/schemas";
import { dispatchNotificationCampaign } from "@/server/services/notification.service";
import { recordAdminAuditLog } from "@/server/services/audit";

export async function POST(request: Request) {
  try {
    const admin = await requireAdmin(request, "notifications.send");
    const body = await request.json();
    const input = adminNotificationSchema.parse(body);
    const db = getDb();

    const [campaign] = await db
      .insert(notificationCampaigns)
      .values({
        title: input.title.trim(),
        message: input.message.trim(),
        imageUrl: input.imageUrl ? input.imageUrl.trim() : null,
        category: input.category,
        targetScreen: input.targetScreen,
        audienceType: input.audienceType,
        channels: input.channels,
        targetOwnerIds: input.targetOwnerIds,
        targetEmails: input.targetEmails,
        targetMobiles: input.targetMobiles,
        status: "draft",
        createdByAdminId: admin.id,
      })
      .returning();

    const dispatched = await dispatchNotificationCampaign(campaign.id);

    await recordAdminAuditLog({
      adminUserId: admin.id,
      actorEmail: admin.email,
      actionType: "notification_sent",
      targetType: "notification_campaign",
      targetId: dispatched.id,
      targetOwnerId: input.audienceType === "individual" ? input.targetOwnerIds[0] ?? null : null,
      summary: `Sent ${dispatched.channels} notification "${dispatched.title}" (${dispatched.sentCount} push, ${dispatched.emailSentCount} email)`,
      details: {
        audienceType: dispatched.audienceType,
        channels: dispatched.channels,
        category: dispatched.category,
        sentCount: dispatched.sentCount,
        failedCount: dispatched.failedCount,
        emailSentCount: dispatched.emailSentCount,
        emailFailedCount: dispatched.emailFailedCount,
      },
      request,
    });

    return apiOk({ campaign: dispatched }, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
