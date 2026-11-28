import { apiOk, handleApiError, requireOwner } from "@/server/auth/guards";
import { getOwnerPaymentHistory } from "@/server/services/subscription.service";

export async function GET(request: Request) {
  try {
    const owner = await requireOwner(request, { allowSuspended: true });
    const payments = await getOwnerPaymentHistory(owner.id);
    return apiOk({ payments });
  } catch (error) {
    return handleApiError(error);
  }
}
