import { apiOk, handleApiError, requireCronAuth } from "@/server/auth/guards";
import { reconcileSubscriptions } from "@/server/services/subscription.service";
import { processDueScheduledCampaigns } from "@/server/services/notification.service";

export async function POST(request: Request) {
  try {
    requireCronAuth(request);
    const subResult = await reconcileSubscriptions();
    const campaignResult = await processDueScheduledCampaigns();

    return apiOk({
      subscriptions: subResult,
      notifications: campaignResult,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
