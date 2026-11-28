import { eq, and, isNull } from "drizzle-orm";
import { getDb } from "@/server/db";
import { shopOwners, ownerSessions } from "@/server/db/schema";
import { apiOk, ApiError, handleApiError, requireAdmin } from "@/server/auth/guards";
import { adminOwnerStatusSchema } from "@/server/validators/schemas";
import { recordAdminAuditLog, recordOwnerActivityEvent } from "@/server/services/audit";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdmin(request, "owners.status");
    const { id } = await context.params;
    const body = await request.json();
    const input = adminOwnerStatusSchema.parse(body);
    const db = getDb();
    const now = new Date();

    const [existing] = await db
      .select()
      .from(shopOwners)
      .where(and(eq(shopOwners.id, id), isNull(shopOwners.deletedAt)))
      .limit(1);

    if (!existing) {
      throw new ApiError(404, "OWNER_NOT_FOUND", "Shop owner not found");
    }

    const [updated] = await db
      .update(shopOwners)
      .set({ accountStatus: input.accountStatus, updatedAt: now })
      .where(eq(shopOwners.id, id))
      .returning();

    if (input.accountStatus === "suspended" || input.accountStatus === "deactivated") {
      await db
        .update(ownerSessions)
        .set({ revokedAt: now })
        .where(eq(ownerSessions.ownerId, id));
    }

    await recordOwnerActivityEvent({
      ownerId: id,
      eventType: "status_changed",
      description: `Account status changed from ${existing.accountStatus} to ${input.accountStatus}`,
      metadata: { reason: input.reason ?? null },
    });

    await recordAdminAuditLog({
      adminUserId: admin.id,
      actorEmail: admin.email,
      actionType:
        input.accountStatus === "suspended"
          ? "owner_account_suspended"
          : "owner_account_status_changed",
      targetType: "shop_owner",
      targetId: id,
      targetOwnerId: id,
      summary: `Changed ${existing.ownerCode} account status to ${input.accountStatus}`,
      details: { previousStatus: existing.accountStatus, newStatus: input.accountStatus, reason: input.reason },
      request,
    });

    return apiOk({ owner: updated });
  } catch (error) {
    return handleApiError(error);
  }
}
