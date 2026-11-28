import { apiOk, handleApiError, requireAdmin } from "@/server/auth/guards";
import { getDashboardOverviewData } from "@/server/services/analytics.service";

export async function GET(request: Request) {
  try {
    await requireAdmin(request, "overview.read");
    const data = await getDashboardOverviewData();
    return apiOk(data);
  } catch (error) {
    return handleApiError(error);
  }
}
