import { z } from "zod";
import { apiOk, handleApiError, requireAdmin } from "@/server/auth/guards";
import {
  previewNotificationAudience,
  type AudienceType,
  type NotificationChannels,
} from "@/server/services/notification.service";

const previewSchema = z.object({
  audienceType: z.enum([
    "individual",
    "all_owners",
    "active_subscribers",
    "expired_subscribers",
    "monthly_users",
    "yearly_users",
    "trial_users",
    "inactive_users",
    "custom",
  ]),
  channels: z.enum(["push", "email", "both"]).default("both"),
  targetOwnerIds: z.array(z.string().uuid()).default([]),
  targetEmails: z.array(z.string().email().max(255)).default([]),
  targetMobiles: z.array(z.string().min(7).max(20)).default([]),
});

export async function POST(request: Request) {
  try {
    await requireAdmin(request, "notifications.read");
    const body = await request.json();
    const input = previewSchema.parse(body);

    const preview = await previewNotificationAudience(
      input.audienceType as AudienceType,
      input.targetOwnerIds,
      input.targetEmails,
      input.targetMobiles,
      input.channels as NotificationChannels
    );
    return apiOk(preview);
  } catch (error) {
    return handleApiError(error);
  }
}
