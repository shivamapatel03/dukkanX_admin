import { getDb } from "@/server/db";
import { notificationCampaigns } from "@/server/db/schema";
import { apiOk, ApiError, handleApiError, requireAdmin } from "@/server/auth/guards";
import { adminNotificationSchema } from "@/server/validators/schemas";
import {
  previewNotificationAudience,
  type AudienceType,
  type NotificationChannels,
} from "@/server/services/notification.service";
import { recordAdminAuditLog } from "@/server/services/audit";

export async function POST(request: Request) {
  try {
    const admin = await requireAdmin(request, "notifications.send");
    const body = await request.json();
    const input = adminNotificationSchema.parse(body);

    if (!input.scheduledFor) {
      throw new ApiError(400, "SCHEDULE_TIME_REQUIRED", "scheduledFor timestamp is required");
    }

    const scheduledDate = new Date(input.scheduledFor);
    if (scheduledDate.getTime() <= Date.now()) {
      throw new ApiError(400, "INVALID_SCHEDULE_TIME", "Scheduled time must be in the future");
    }

    const preview = await previewNotificationAudience(
      input.audienceType as AudienceType,
      input.targetOwnerIds,
      input.targetEmails,
      input.targetMobiles,
      input.channels as NotificationChannels
    );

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
        status: "scheduled",
        scheduledFor: scheduledDate,
        totalRecipients: Math.max(preview.recipientOwnerCount, preview.targetEmailCount),
        createdByAdminId: admin.id,
      })
      .returning();

    await recordAdminAuditLog({
      adminUserId: admin.id,
      actorEmail: admin.email,
      actionType: "notification_scheduled",
      targetType: "notification_campaign",
      targetId: campaign.id,
      summary: `Scheduled ${campaign.channels} notification "${campaign.title}" for ${scheduledDate.toISOString()} (${preview.recipientOwnerCount} owners, ${preview.targetEmailCount} emails)`,
      request,
    });

    return apiOk({ campaign }, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
