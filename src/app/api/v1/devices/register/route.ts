import { eq, and } from "drizzle-orm";
import { getDb } from "@/server/db";
import { ownerDevices, deviceNotificationTokens, shopOwners } from "@/server/db/schema";
import { apiOk, handleApiError, requireOwner } from "@/server/auth/guards";
import { androidRegisterDeviceSchema } from "@/server/validators/schemas";
import { recordOwnerActivityEvent } from "@/server/services/audit";

export async function POST(request: Request) {
  try {
    const owner = await requireOwner(request);
    const body = await request.json();
    const input = androidRegisterDeviceSchema.parse(body);
    const db = getDb();
    const now = new Date();

    const [existing] = await db
      .select()
      .from(ownerDevices)
      .where(
        and(
          eq(ownerDevices.ownerId, owner.id),
          eq(ownerDevices.deviceIdentifier, input.deviceIdentifier)
        )
      )
      .limit(1);

    let device: typeof ownerDevices.$inferSelect;
    if (existing) {
      const [updated] = await db
        .update(ownerDevices)
        .set({
          deviceModel: input.deviceModel,
          androidVersion: input.androidVersion,
          appVersion: input.appVersion,
          appVersionCode: input.appVersionCode ?? existing.appVersionCode,
          lastActiveAt: now,
          lastSyncAt: now,
          isActive: true,
          deletedAt: null,
          updatedAt: now,
        })
        .where(eq(ownerDevices.id, existing.id))
        .returning();
      device = updated;
    } else {
      const [created] = await db
        .insert(ownerDevices)
        .values({
          ownerId: owner.id,
          deviceIdentifier: input.deviceIdentifier,
          deviceModel: input.deviceModel,
          androidVersion: input.androidVersion,
          appVersion: input.appVersion,
          appVersionCode: input.appVersionCode ?? null,
          registeredAt: input.registeredAt ? new Date(input.registeredAt) : now,
          lastActiveAt: now,
          lastSyncAt: now,
          isActive: true,
        })
        .returning();
      device = created;

      await recordOwnerActivityEvent({
        ownerId: owner.id,
        eventType: "device_registered",
        description: `Registered device ${input.deviceModel} (Android ${input.androidVersion}, v${input.appVersion})`,
        metadata: { deviceId: device.id },
      });
    }

    if (input.fcmToken) {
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
    }

    await db
      .update(shopOwners)
      .set({ lastActiveAt: now, updatedAt: now })
      .where(eq(shopOwners.id, owner.id));

    return apiOk({
      deviceId: device.id,
      deviceIdentifier: device.deviceIdentifier,
      registeredAt: device.registeredAt.toISOString(),
      lastSyncAt: device.lastSyncAt.toISOString(),
    });
  } catch (error) {
    return handleApiError(error);
  }
}
