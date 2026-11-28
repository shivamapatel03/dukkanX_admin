import { eq, and, isNull } from "drizzle-orm";
import { getDb } from "@/server/db";
import { ownerDevices, deviceNotificationTokens } from "@/server/db/schema";
import { apiOk, ApiError, handleApiError, requireAdmin } from "@/server/auth/guards";
import { recordAdminAuditLog } from "@/server/services/audit";

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdmin(request, "devices.delete");
    const { id } = await context.params;
    const db = getDb();
    const now = new Date();

    const [device] = await db
      .select()
      .from(ownerDevices)
      .where(and(eq(ownerDevices.id, id), isNull(ownerDevices.deletedAt)))
      .limit(1);

    if (!device) {
      throw new ApiError(404, "DEVICE_NOT_FOUND", "Device registration not found");
    }

    await db
      .update(ownerDevices)
      .set({ isActive: false, deletedAt: now, updatedAt: now })
      .where(eq(ownerDevices.id, id));

    await db
      .update(deviceNotificationTokens)
      .set({ tokenStatus: "revoked", updatedAt: now })
      .where(eq(deviceNotificationTokens.deviceId, id));

    await recordAdminAuditLog({
      adminUserId: admin.id,
      actorEmail: admin.email,
      actionType: "device_removed",
      targetType: "owner_device",
      targetId: id,
      targetOwnerId: device.ownerId,
      summary: `Removed obsolete device registration ${device.deviceModel} (${device.deviceIdentifier})`,
      request,
    });

    return apiOk({ removed: true, id });
  } catch (error) {
    return handleApiError(error);
  }
}
