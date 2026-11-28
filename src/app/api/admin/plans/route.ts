import { getDb } from "@/server/db";
import { subscriptionPlans } from "@/server/db/schema";
import { apiOk, handleApiError, requireAdmin } from "@/server/auth/guards";
import { adminCreatePlanSchema } from "@/server/validators/schemas";
import { recordAdminAuditLog } from "@/server/services/audit";

export async function GET(request: Request) {
  try {
    await requireAdmin(request, "subscriptions.read");
    const db = getDb();
    const plans = await db.select().from(subscriptionPlans).orderBy(subscriptionPlans.sortOrder);
    return apiOk({ plans });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const admin = await requireAdmin(request, "settings.write");
    const body = await request.json();
    const input = adminCreatePlanSchema.parse(body);
    const db = getDb();

    const [plan] = await db.insert(subscriptionPlans).values(input).returning();

    await recordAdminAuditLog({
      adminUserId: admin.id,
      actorEmail: admin.email,
      actionType: "subscription_plan_created",
      targetType: "subscription_plan",
      targetId: plan.id,
      summary: `Created subscription plan ${plan.name} (${plan.code})`,
      details: input,
      request,
    });

    return apiOk({ plan }, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
