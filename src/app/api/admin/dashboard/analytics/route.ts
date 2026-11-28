import { apiOk, handleApiError, requireAdmin } from "@/server/auth/guards";
import { getFullAnalyticsData, type AnalyticsRange } from "@/server/services/analytics.service";

export async function GET(request: Request) {
  try {
    await requireAdmin(request, "analytics.read");
    const url = new URL(request.url);
    const range = (url.searchParams.get("range") || "30d") as AnalyticsRange;
    const from = url.searchParams.get("from");
    const to = url.searchParams.get("to");

    const data = await getFullAnalyticsData(range, from, to);
    return apiOk(data);
  } catch (error) {
    return handleApiError(error);
  }
}
