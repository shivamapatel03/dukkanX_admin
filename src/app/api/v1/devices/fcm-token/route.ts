import { eq, and } from "drizzle-orm";
import { getDb } from "@/server/db";
import { ownerDevices, deviceNotificationTokens } from "@/server/db/schema";
import { apiOk, ApiError, handleApiError, requireOwner } from "@/server/auth/guards";
import { androidFcmTokenSchema } from "@/server/validators/schemas";

export async function PATCH(request: Request) {
  try {
    const owner = await requireOwner(request);
    const body = await request.json();
    const input = androidFcmTokenSchema.parse(body);
    const db = getDb();
    const now = new Date();

    const [device] = await db
      .select()
      .from(ownerDevices)
      .where(
        and(
          eq(ownerDevices.ownerId, owner.id),
          eq(ownerDevices.deviceIdentifier, input.deviceIdentifier)
        )
      )
      .limit(1);

    if (!device) {
      throw new ApiError(404, "DEVICE_NOT_FOUND", "Register device before updating FCM token");
    }

    await db
      .insert(deviceNotificationTokens)
      .values({
        deviceId: device.id,
        ownerId: owner.id,
        fcmToken: input.fcmToken,
        tokenStatus: "active",
        lastRefreshedAt: now,
      })
      .onConflictDoUpdate({
        target: deviceNotificationTokens.deviceId,
        set: {
          fcmToken: input.fcmToken,
          tokenStatus: "active",
          lastRefreshedAt: now,
          lastDeliveryError: null,
          updatedAt: now,
        },
      });

    await db
      .update(ownerDevices)
      .set({ lastActiveAt: now, lastSyncAt: now, updatedAt: now })
      .where(eq(ownerDevices.id, device.id));

    return apiOk({ updated: true, deviceId: device.id, refreshedAt: now.toISOString() });
  } catch (error) {
    return handleApiError(error);
  }
}
