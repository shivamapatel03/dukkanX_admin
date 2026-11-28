import { eq } from "drizzle-orm";
import { getDb } from "@/server/db";
import { subscriptions } from "@/server/db/schema";
import { apiOk, ApiError, handleApiError, requireAdmin } from "@/server/auth/guards";
import { adminCancelSubscriptionSchema } from "@/server/validators/schemas";
import { recordAdminAuditLog, recordOwnerActivityEvent } from "@/server/services/audit";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdmin(request, "subscriptions.write");
    const { id } = await context.params;
    const body = await request.json();
    const input = adminCancelSubscriptionSchema.parse(body);
    const db = getDb();
    const now = new Date();

    const [existing] = await db
      .select()
      .from(subscriptions)
      .where(eq(subscriptions.id, id))
      .limit(1);

    if (!existing) {
      throw new ApiError(404, "SUBSCRIPTION_NOT_FOUND", "Subscription not found");
    }

    const [updated] = await db
      .update(subscriptions)
      .set({
        status: "cancelled",
        cancelledAt: now,
        cancellationReason: input.reason,
        autoRenew: false,
        updatedAt: now,
      })
      .where(eq(subscriptions.id, id))
      .returning();

    await recordOwnerActivityEvent({
      ownerId: existing.ownerId,
      eventType: "subscription_cancelled",
      description: `Subscription cancelled: ${input.reason}`,
    });

    await recordAdminAuditLog({
      adminUserId: admin.id,
      actorEmail: admin.email,
      actionType: "subscription_cancelled",
      targetType: "subscription",
      targetId: id,
      targetOwnerId: existing.ownerId,
      summary: `Cancelled subscription ${id}`,
      details: { reason: input.reason },
      request,
    });

    return apiOk({ subscription: updated });
  } catch (error) {
    return handleApiError(error);
  }
}
