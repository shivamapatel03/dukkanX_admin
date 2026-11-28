import { eq, and } from "drizzle-orm";
import { getDb } from "@/server/db";
import { ownerDevices, deviceNotificationTokens } from "@/server/db/schema";
import { apiOk, ApiError, handleApiError, requireOwner } from "@/server/auth/guards";

export async function DELETE(request: Request) {
  try {
    const owner = await requireOwner(request, { allowSuspended: true });
    const db = getDb();
    const now = new Date();

    const url = new URL(request.url);
    const deviceIdentifier = url.searchParams.get("deviceIdentifier");

    let targetDeviceId = owner.deviceId;
    if (deviceIdentifier) {
      const [dev] = await db
        .select({ id: ownerDevices.id })
        .from(ownerDevices)
        .where(
          and(
            eq(ownerDevices.ownerId, owner.id),
            eq(ownerDevices.deviceIdentifier, deviceIdentifier)
          )
        )
        .limit(1);
      targetDeviceId = dev?.id;
    }

    if (!targetDeviceId) {
      throw new ApiError(400, "DEVICE_IDENTIFIER_REQUIRED", "Device identifier or device-scoped token required");
    }

    await db
      .update(ownerDevices)
      .set({ isActive: false, deletedAt: now, updatedAt: now })
      .where(and(eq(ownerDevices.id, targetDeviceId), eq(ownerDevices.ownerId, owner.id)));

    await db
      .update(deviceNotificationTokens)
      .set({ tokenStatus: "revoked", updatedAt: now })
      .where(eq(deviceNotificationTokens.deviceId, targetDeviceId));

    return apiOk({ deregistered: true, deviceId: targetDeviceId });
  } catch (error) {
    return handleApiError(error);
  }
}
