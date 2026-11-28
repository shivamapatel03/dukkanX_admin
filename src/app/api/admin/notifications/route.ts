import { desc } from "drizzle-orm";
import { getDb } from "@/server/db";
import { notificationCampaigns } from "@/server/db/schema";
import { apiOk, handleApiError, requireAdmin } from "@/server/auth/guards";

export async function GET(request: Request) {
  try {
    await requireAdmin(request, "notifications.read");
    const db = getDb();
    const campaigns = await db
      .select()
      .from(notificationCampaigns)
      .orderBy(desc(notificationCampaigns.createdAt))
      .limit(100);

    return apiOk({ campaigns });
  } catch (error) {
    return handleApiError(error);
  }
}
