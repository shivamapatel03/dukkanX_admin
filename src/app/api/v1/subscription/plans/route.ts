import { apiOk, handleApiError } from "@/server/auth/guards";
import { getAllActivePlans } from "@/server/services/subscription.service";

export async function GET() {
  try {
    const plans = await getAllActivePlans();
    return apiOk({ plans });
  } catch (error) {
    return handleApiError(error);
  }
}
