import { eq } from "drizzle-orm";
import { getDb } from "@/server/db";
import { subscriptions } from "@/server/db/schema";
import { apiOk, ApiError, handleApiError, requireAdmin } from "@/server/auth/guards";
import { adminExtendSubscriptionSchema } from "@/server/validators/schemas";
import { recordAdminAuditLog, recordOwnerActivityEvent } from "@/server/services/audit";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdmin(request, "subscriptions.write");
    const { id } = await context.params;
    const body = await request.json();
    const input = adminExtendSubscriptionSchema.parse(body);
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

    const baseDate = existing.expiryDate.getTime() > now.getTime() ? existing.expiryDate : now;
    const newExpiry = new Date(baseDate.getTime() + input.extendDays * 24 * 60 * 60 * 1000);

    const isTrialExtension =
      input.asTrial === true ||
      (input.asTrial !== false &&
        (existing.status === "free_trial" ||
          (existing.status === "expired" && existing.amountInPaise === 0)));

    const nextStatus = isTrialExtension
      ? "free_trial"
      : existing.status === "expired" || existing.status === "expiring_soon"
        ? "active"
        : existing.status;

    const [updated] = await db
      .update(subscriptions)
      .set({
        expiryDate: newExpiry,
        status: nextStatus,
        updatedAt: now,
      })
      .where(eq(subscriptions.id, id))
      .returning();

    await recordOwnerActivityEvent({
      ownerId: existing.ownerId,
      eventType: isTrialExtension ? "trial_extended" : "subscription_extended",
      description: `${isTrialExtension ? "Free trial" : "Subscription"} increased by ${input.extendDays} days until ${newExpiry.toISOString().slice(0, 10)}`,
      metadata: { reason: input.reason ?? null, asTrial: isTrialExtension },
    });

    await recordAdminAuditLog({
      adminUserId: admin.id,
      actorEmail: admin.email,
      actionType: isTrialExtension ? "trial_extended" : "subscription_extended",
      targetType: "subscription",
      targetId: id,
      targetOwnerId: existing.ownerId,
      summary: `${isTrialExtension ? "Increased trial" : "Extended subscription"} ${id} by ${input.extendDays} days`,
      details: {
        extendDays: input.extendDays,
        asTrial: isTrialExtension,
        newExpiry: newExpiry.toISOString(),
        reason: input.reason,
      },
      request,
    });

    return apiOk({ subscription: updated });
  } catch (error) {
    return handleApiError(error);
  }
}
