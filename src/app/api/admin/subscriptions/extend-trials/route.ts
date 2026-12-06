import { and, desc, eq, inArray } from "drizzle-orm";
import { getDb } from "@/server/db";
import { subscriptions } from "@/server/db/schema";
import { apiOk, handleApiError, requireAdmin } from "@/server/auth/guards";
import { adminBulkExtendTrialsSchema } from "@/server/validators/schemas";
import { recordAdminAuditLog, recordOwnerActivityEvent } from "@/server/services/audit";

export async function POST(request: Request) {
  try {
    const admin = await requireAdmin(request, "subscriptions.write");
    const body = await request.json();
    const input = adminBulkExtendTrialsSchema.parse(body);
    const db = getDb();
    const now = new Date();

    const targetStatuses: ("free_trial" | "expired")[] = input.includeExpiredTrials
      ? ["free_trial", "expired"]
      : ["free_trial"];

    const candidates = await db
      .select()
      .from(subscriptions)
      .where(
        and(
          inArray(subscriptions.status, targetStatuses),
          eq(subscriptions.amountInPaise, 0)
        )
      )
      .orderBy(desc(subscriptions.createdAt));

    // Only touch each owner's latest free-trial record so we never reactivate superseded old trials
    const latestByOwner = new Map<string, (typeof candidates)[number]>();
    for (const sub of candidates) {
      if (!latestByOwner.has(sub.ownerId)) {
        latestByOwner.set(sub.ownerId, sub);
      }
    }

    let updatedCount = 0;
    const msToAdd = input.extendDays * 24 * 60 * 60 * 1000;

    for (const sub of latestByOwner.values()) {
      const baseDate = sub.expiryDate.getTime() > now.getTime() ? sub.expiryDate : now;
      const newExpiry = new Date(baseDate.getTime() + msToAdd);

      await db
        .update(subscriptions)
        .set({
          expiryDate: newExpiry,
          status: "free_trial",
          updatedAt: now,
        })
        .where(eq(subscriptions.id, sub.id));

      await recordOwnerActivityEvent({
        ownerId: sub.ownerId,
        eventType: "trial_extended",
        description: `Admin increased free trial by ${input.extendDays} days until ${newExpiry.toISOString().slice(0, 10)}`,
        metadata: { reason: input.reason ?? "Admin bulk trial extension" },
      });

      updatedCount += 1;
    }

    await recordAdminAuditLog({
      adminUserId: admin.id,
      actorEmail: admin.email,
      actionType: "bulk_trials_extended",
      targetType: "subscription",
      targetId: "bulk_trials",
      summary: `Increased ${updatedCount} free trial(s) by +${input.extendDays} days`,
      details: {
        extendDays: input.extendDays,
        includeExpiredTrials: input.includeExpiredTrials,
        updatedCount,
        reason: input.reason ?? null,
      },
      request,
    });

    return apiOk({
      updatedCount,
      extendDays: input.extendDays,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
