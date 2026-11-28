import { eq } from "drizzle-orm";
import { getDb } from "@/server/db";
import { subscriptionPlans } from "@/server/db/schema";
import { apiOk, ApiError, handleApiError, requireAdmin } from "@/server/auth/guards";
import { adminUpdatePlanSchema } from "@/server/validators/schemas";
import { recordAdminAuditLog } from "@/server/services/audit";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdmin(request, "settings.write");
    const { id } = await context.params;
    const body = await request.json();
    const input = adminUpdatePlanSchema.parse(body);
    const db = getDb();

    const [existing] = await db
      .select()
      .from(subscriptionPlans)
      .where(eq(subscriptionPlans.id, id))
      .limit(1);

    if (!existing) {
      throw new ApiError(404, "PLAN_NOT_FOUND", "Subscription plan not found");
    }

    const [updated] = await db
      .update(subscriptionPlans)
      .set({ ...input, updatedAt: new Date() })
      .where(eq(subscriptionPlans.id, id))
      .returning();

    await recordAdminAuditLog({
      adminUserId: admin.id,
      actorEmail: admin.email,
      actionType: "subscription_plan_updated",
      targetType: "subscription_plan",
      targetId: id,
      summary: `Updated subscription plan ${updated.name} (${updated.code})`,
      details: input,
      request,
    });

    return apiOk({ plan: updated });
  } catch (error) {
    return handleApiError(error);
  }
}
