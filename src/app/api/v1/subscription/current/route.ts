import { apiOk, handleApiError, requireOwner } from "@/server/auth/guards";
import { getAuthoritativeOwnerSubscription } from "@/server/services/subscription.service";

export async function GET(request: Request) {
  try {
    const owner = await requireOwner(request, { allowSuspended: true });
    const subscription = await getAuthoritativeOwnerSubscription(owner.id);
    return apiOk(subscription);
  } catch (error) {
    return handleApiError(error);
  }
}
