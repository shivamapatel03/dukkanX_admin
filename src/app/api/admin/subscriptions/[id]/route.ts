import { eq } from "drizzle-orm";
import { getDb } from "@/server/db";
import { subscriptions, subscriptionPlans } from "@/server/db/schema";
import { apiOk, ApiError, handleApiError, requireAdmin } from "@/server/auth/guards";
import { adminUpdateSubscriptionSchema } from "@/server/validators/schemas";
import { recordAdminAuditLog } from "@/server/services/audit";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdmin(request, "subscriptions.write");
    const { id } = await context.params;
    const body = await request.json();
    const input = adminUpdateSubscriptionSchema.parse(body);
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

    if (input.planId) {
      const [plan] = await db
        .select({ id: subscriptionPlans.id })
        .from(subscriptionPlans)
        .where(eq(subscriptionPlans.id, input.planId))
        .limit(1);
      if (!plan) throw new ApiError(404, "PLAN_NOT_FOUND", "Target plan not found");
    }

    const [updated] = await db
      .update(subscriptions)
      .set({
        ...(input.planId ? { planId: input.planId } : {}),
        ...(input.status ? { status: input.status } : {}),
        ...(input.expiryDate ? { expiryDate: new Date(input.expiryDate) } : {}),
        ...(input.autoRenew !== undefined ? { autoRenew: input.autoRenew } : {}),
        ...(input.notes !== undefined ? { notes: input.notes } : {}),
        updatedAt: now,
      })
      .where(eq(subscriptions.id, id))
      .returning();

    await recordAdminAuditLog({
      adminUserId: admin.id,
      actorEmail: admin.email,
      actionType: "subscription_updated",
      targetType: "subscription",
      targetId: id,
      targetOwnerId: existing.ownerId,
      summary: `Updated subscription ${id} (${input.status ?? "details updated"})`,
      details: input,
      request,
    });

    return apiOk({ subscription: updated });
  } catch (error) {
    return handleApiError(error);
  }
}
