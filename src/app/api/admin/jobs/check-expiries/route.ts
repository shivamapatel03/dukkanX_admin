import { apiOk, handleApiError, requireAdmin } from "@/server/auth/guards";
import { reconcileSubscriptions } from "@/server/services/subscription.service";
import { processDueScheduledCampaigns } from "@/server/services/notification.service";
import { recordAdminAuditLog } from "@/server/services/audit";

export async function POST(request: Request) {
  try {
    const admin = await requireAdmin(request, "subscriptions.write");
    const subResult = await reconcileSubscriptions();
    const campaignResult = await processDueScheduledCampaigns();

    await recordAdminAuditLog({
      adminUserId: admin.id,
      actorEmail: admin.email,
      actionType: "subscription_expiry_check_run",
      targetType: "system_job",
      summary: `Ran manual subscription expiry reconciliation (${subResult.expiredCount} expired, ${subResult.expiringSoonCount} expiring soon)`,
      details: { subResult, campaignResult },
      request,
    });

    return apiOk({ subscriptions: subResult, notifications: campaignResult });
  } catch (error) {
    return handleApiError(error);
  }
}
