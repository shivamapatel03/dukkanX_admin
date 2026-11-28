import { eq, and, isNull, desc } from "drizzle-orm";
import { getDb } from "@/server/db";
import { ownerDevices, deviceNotificationTokens } from "@/server/db/schema";
import { apiOk, handleApiError, requireAdmin } from "@/server/auth/guards";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdmin(request, "owners.read");
    const { id } = await context.params;
    const db = getDb();

    const rows = await db
      .select({
        device: ownerDevices,
        tokenStatus: deviceNotificationTokens.tokenStatus,
        lastTokenRefresh: deviceNotificationTokens.lastRefreshedAt,
      })
      .from(ownerDevices)
      .leftJoin(deviceNotificationTokens, eq(deviceNotificationTokens.deviceId, ownerDevices.id))
      .where(and(eq(ownerDevices.ownerId, id), isNull(ownerDevices.deletedAt)))
      .orderBy(desc(ownerDevices.lastActiveAt));

    return apiOk({
      devices: rows.map((r) => ({
        ...r.device,
        tokenStatus: r.tokenStatus ?? "none",
        lastTokenRefresh: r.lastTokenRefresh?.toISOString() ?? null,
      })),
    });
  } catch (error) {
    return handleApiError(error);
  }
}
