import { eq, desc, sql, and, isNull } from "drizzle-orm";
import { getDb } from "@/server/db";
import { subscriptions, subscriptionPlans, shopOwners, shops, paymentTransactions } from "@/server/db/schema";
import { apiOk, ApiError, handleApiError, requireAdmin } from "@/server/auth/guards";
import { adminCreateSubscriptionSchema } from "@/server/validators/schemas";
import { recordAdminAuditLog, recordOwnerActivityEvent } from "@/server/services/audit";
import { calculateDiscountWithCoupon, computeEffectiveStatus } from "@/server/services/subscription.service";

export async function GET(request: Request) {
  try {
    await requireAdmin(request, "subscriptions.read");
    const db = getDb();
    const url = new URL(request.url);
    const statusFilter = url.searchParams.get("status") || "";
    const search = url.searchParams.get("search")?.trim().toLowerCase() || "";
    const now = new Date();
    const sevenDaysAhead = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
    const thirtyDaysAhead = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

    const rows = await db
      .select({
        sub: subscriptions,
        ownerName: shopOwners.fullName,
        ownerCode: shopOwners.ownerCode,
        ownerEmail: shopOwners.email,
        shopName: shops.shopName,
        planName: subscriptionPlans.name,
        planCode: subscriptionPlans.code,
        planPrice: subscriptionPlans.priceInPaise,
      })
      .from(subscriptions)
      .innerJoin(shopOwners, eq(subscriptions.ownerId, shopOwners.id))
      .leftJoin(shops, and(eq(shops.ownerId, shopOwners.id), eq(shops.isPrimary, true), isNull(shops.deletedAt)))
      .innerJoin(subscriptionPlans, eq(subscriptions.planId, subscriptionPlans.id))
      .orderBy(desc(subscriptions.createdAt))
      .limit(200);

    const latestPayments = await db
      .select({
        subscriptionId: paymentTransactions.subscriptionId,
        status: paymentTransactions.status,
      })
      .from(paymentTransactions)
      .orderBy(desc(paymentTransactions.createdAt));

    const payStatusBySub = new Map<string, string>();
    for (const p of latestPayments) {
      if (p.subscriptionId && !payStatusBySub.has(p.subscriptionId)) {
        payStatusBySub.set(p.subscriptionId, p.status);
      }
    }

    const mapped = rows.map((r) => {
      const effectiveStatus = computeEffectiveStatus(r.sub.status, r.sub.expiryDate, now);
      return {
        id: r.sub.id,
        ownerId: r.sub.ownerId,
        ownerCode: r.ownerCode,
        ownerName: r.ownerName,
        ownerEmail: r.ownerEmail ?? "",
        shopName: r.shopName || "—",
        planId: r.sub.planId,
        planName: r.planName,
        planCode: r.planCode,
        amountInPaise: r.sub.amountInPaise,
        discountInPaise: r.sub.discountInPaise,
        startDate: r.sub.startDate.toISOString(),
        expiryDate: r.sub.expiryDate.toISOString(),
        status: effectiveStatus,
        paymentStatus: payStatusBySub.get(r.sub.id) ?? (r.sub.amountInPaise === 0 ? "trial" : "manual"),
        autoRenew: r.sub.autoRenew,
        notes: r.sub.notes,
        createdAt: r.sub.createdAt.toISOString(),
      };
    });

    const overview = {
      total: mapped.length,
      active: mapped.filter((s) => s.status === "active" || s.status === "expiring_soon").length,
      expired: mapped.filter((s) => s.status === "expired").length,
      cancelled: mapped.filter((s) => s.status === "cancelled").length,
      trial: mapped.filter((s) => s.status === "free_trial").length,
      expiring7Days: mapped.filter(
        (s) =>
          (s.status === "active" || s.status === "expiring_soon" || s.status === "free_trial") &&
          new Date(s.expiryDate) <= sevenDaysAhead &&
          new Date(s.expiryDate) > now
      ).length,
      expiring30Days: mapped.filter(
        (s) =>
          (s.status === "active" || s.status === "expiring_soon" || s.status === "free_trial") &&
          new Date(s.expiryDate) <= thirtyDaysAhead &&
          new Date(s.expiryDate) > now
      ).length,
    };

    const filtered = mapped.filter((s) => {
      if (statusFilter && s.status !== statusFilter) return false;
      if (
        search &&
        !s.ownerName.toLowerCase().includes(search) &&
        !s.shopName.toLowerCase().includes(search) &&
        !s.ownerCode.toLowerCase().includes(search) &&
        !(s.ownerEmail || "").toLowerCase().includes(search)
      ) {
        return false;
      }
      return true;
    });

    void sql;
    return apiOk({ overview, items: filtered });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const admin = await requireAdmin(request, "subscriptions.write");
    const body = await request.json();
    const input = adminCreateSubscriptionSchema.parse(body);
    const db = getDb();
    const now = new Date();

    const [owner] = await db
      .select()
      .from(shopOwners)
      .where(and(eq(shopOwners.id, input.ownerId), isNull(shopOwners.deletedAt)))
      .limit(1);

    if (!owner) {
      throw new ApiError(404, "OWNER_NOT_FOUND", "Shop owner not found");
    }

    const [plan] = await db
      .select()
      .from(subscriptionPlans)
      .where(eq(subscriptionPlans.id, input.planId))
      .limit(1);

    if (!plan) {
      throw new ApiError(404, "PLAN_NOT_FOUND", "Subscription plan not found");
    }

    const durationDays =
      input.durationDays ??
      (input.status === "free_trial" ? (plan.trialDays > 0 ? plan.trialDays : 14) : plan.durationDays);

    let couponId: string | null = null;
    let discountInPaise = 0;
    let amountInPaise = input.status === "free_trial" ? 0 : plan.priceInPaise;

    if (input.couponCode && input.status !== "free_trial") {
      const calc = await calculateDiscountWithCoupon({
        planCode: plan.code,
        baseAmountInPaise: plan.priceInPaise,
        couponCode: input.couponCode,
      });
      couponId = calc.coupon?.id ?? null;
      discountInPaise = calc.discountInPaise;
      amountInPaise = calc.finalAmountInPaise;
    }

    const expiryDate = new Date(now.getTime() + durationDays * 24 * 60 * 60 * 1000);

    const [created] = await db
      .insert(subscriptions)
      .values({
        ownerId: owner.id,
        planId: plan.id,
        status: input.status,
        startDate: now,
        expiryDate,
        amountInPaise,
        discountInPaise,
        couponId,
        createdByAdminId: admin.id,
        notes: input.notes ?? `Assigned by ${admin.email}`,
      })
      .returning();

    await recordOwnerActivityEvent({
      ownerId: owner.id,
      eventType: "subscription_assigned",
      description: `Admin assigned ${plan.name} (${input.status}) until ${expiryDate.toISOString().slice(0, 10)}`,
    });

    await recordAdminAuditLog({
      adminUserId: admin.id,
      actorEmail: admin.email,
      actionType: "subscription_created",
      targetType: "subscription",
      targetId: created.id,
      targetOwnerId: owner.id,
      summary: `Created ${input.status} subscription (${plan.name}) for ${owner.ownerCode}`,
      details: { planId: plan.id, durationDays, amountInPaise, discountInPaise },
      request,
    });

    return apiOk({ subscription: created }, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
