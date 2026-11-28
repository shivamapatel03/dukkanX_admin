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

    const [updated] = await db
      .update(subscriptions)
      .set({
        expiryDate: newExpiry,
        status: existing.status === "expired" || existing.status === "expiring_soon" ? "active" : existing.status,
        updatedAt: now,
      })
      .where(eq(subscriptions.id, id))
      .returning();

    await recordOwnerActivityEvent({
      ownerId: existing.ownerId,
      eventType: "subscription_extended",
      description: `Subscription extended by ${input.extendDays} days until ${newExpiry.toISOString().slice(0, 10)}`,
      metadata: { reason: input.reason ?? null },
    });

    await recordAdminAuditLog({
      adminUserId: admin.id,
      actorEmail: admin.email,
      actionType: "subscription_extended",
      targetType: "subscription",
      targetId: id,
      targetOwnerId: existing.ownerId,
      summary: `Extended subscription ${id} by ${input.extendDays} days`,
      details: { extendDays: input.extendDays, newExpiry: newExpiry.toISOString(), reason: input.reason },
      request,
    });

    return apiOk({ subscription: updated });
  } catch (error) {
    return handleApiError(error);
  }
}
