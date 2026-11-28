import { sql, desc, eq, and, gte, lte, isNull } from "drizzle-orm";
import { getDb } from "@/server/db";
import {
  shopOwners,
  shops,
  subscriptions,
  subscriptionPlans,
  paymentTransactions,
  adminActivityLogs,
  ownerActivityEvents,
  supportTickets,
  ownerDevices,
} from "@/server/db/schema";

export type AnalyticsRange = "today" | "7d" | "30d" | "90d" | "custom";

export function resolveDateRange(range: AnalyticsRange, fromStr?: string | null, toStr?: string | null) {
  const end = toStr ? new Date(toStr) : new Date();
  let start: Date;

  if (range === "custom" && fromStr) {
    start = new Date(fromStr);
  } else if (range === "today") {
    start = new Date(end);
    start.setHours(0, 0, 0, 0);
  } else if (range === "7d") {
    start = new Date(end.getTime() - 7 * 24 * 60 * 60 * 1000);
  } else if (range === "90d") {
    start = new Date(end.getTime() - 90 * 24 * 60 * 60 * 1000);
  } else {
    start = new Date(end.getTime() - 30 * 24 * 60 * 60 * 1000);
  }

  return { start, end };
}

export async function getDashboardOverviewData() {
  const db = getDb();
  const now = new Date();
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  const sevenDaysAhead = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  const sixMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 5, 1);

  const [ownerCounts] = await db
    .select({
      totalOwners: sql<number>`count(*)::int`,
      activeOwners: sql<number>`count(*) filter (where ${shopOwners.accountStatus} = 'active')::int`,
      newRegistrations: sql<number>`count(*) filter (where ${shopOwners.registeredAt} >= ${thirtyDaysAgo})::int`,
    })
    .from(shopOwners)
    .where(isNull(shopOwners.deletedAt));

  const [subCounts] = await db
    .select({
      activeSubscriptions: sql<number>`count(*) filter (where ${subscriptions.status} in ('active', 'expiring_soon', 'free_trial') and ${subscriptions.expiryDate} > ${now})::int`,
      expiredSubscriptions: sql<number>`count(*) filter (where ${subscriptions.status} = 'expired' or ${subscriptions.expiryDate} <= ${now})::int`,
      expiringSoon: sql<number>`count(*) filter (where ${subscriptions.status} in ('active', 'expiring_soon', 'free_trial') and ${subscriptions.expiryDate} > ${now} and ${subscriptions.expiryDate} <= ${sevenDaysAhead})::int`,
    })
    .from(subscriptions);

  const [paymentTotals] = await db
    .select({
      monthlyRevenueInPaise: sql<number>`coalesce(sum(${paymentTransactions.amountInPaise}) filter (where ${paymentTransactions.status} = 'successful' and ${paymentTransactions.paidAt} >= ${startOfMonth}), 0)::bigint`,
      totalSuccessfulPayments: sql<number>`count(*) filter (where ${paymentTransactions.status} = 'successful')::int`,
      totalCollectedInPaise: sql<number>`coalesce(sum(${paymentTransactions.amountInPaise}) filter (where ${paymentTransactions.status} = 'successful'), 0)::bigint`,
      failedPayments: sql<number>`count(*) filter (where ${paymentTransactions.status} = 'failed')::int`,
      pendingPayments: sql<number>`count(*) filter (where ${paymentTransactions.status} = 'pending')::int`,
    })
    .from(paymentTransactions);

  const monthlyRevenueRows = await db
    .select({
      month: sql<string>`to_char(date_trunc('month', coalesce(${paymentTransactions.paidAt}, ${paymentTransactions.createdAt})), 'YYYY-MM')`,
      label: sql<string>`to_char(date_trunc('month', coalesce(${paymentTransactions.paidAt}, ${paymentTransactions.createdAt})), 'Mon YY')`,
      revenueInPaise: sql<number>`coalesce(sum(${paymentTransactions.amountInPaise}) filter (where ${paymentTransactions.status} = 'successful'), 0)::bigint`,
      successCount: sql<number>`count(*) filter (where ${paymentTransactions.status} = 'successful')::int`,
      failedCount: sql<number>`count(*) filter (where ${paymentTransactions.status} = 'failed')::int`,
    })
    .from(paymentTransactions)
    .where(gte(paymentTransactions.createdAt, sixMonthsAgo))
    .groupBy(sql`1, 2`)
    .orderBy(sql`1`);

  const registrationRows = await db
    .select({
      month: sql<string>`to_char(date_trunc('month', ${shopOwners.registeredAt}), 'YYYY-MM')`,
      label: sql<string>`to_char(date_trunc('month', ${shopOwners.registeredAt}), 'Mon YY')`,
      registrations: sql<number>`count(*)::int`,
    })
    .from(shopOwners)
    .where(and(isNull(shopOwners.deletedAt), gte(shopOwners.registeredAt, sixMonthsAgo)))
    .groupBy(sql`1, 2`)
    .orderBy(sql`1`);

  const subscriptionMonthlyGrowth = await db
    .select({
      month: sql<string>`to_char(date_trunc('month', ${subscriptions.createdAt}), 'YYYY-MM')`,
      label: sql<string>`to_char(date_trunc('month', ${subscriptions.createdAt}), 'Mon YY')`,
      total: sql<number>`count(*)::int`,
      active: sql<number>`count(*) filter (where ${subscriptions.status} in ('active', 'expiring_soon'))::int`,
    })
    .from(subscriptions)
    .where(gte(subscriptions.createdAt, sixMonthsAgo))
    .groupBy(sql`1, 2`)
    .orderBy(sql`1`);

  const recentOwnerEvents = await db
    .select({
      id: ownerActivityEvents.id,
      ownerId: ownerActivityEvents.ownerId,
      ownerName: shopOwners.fullName,
      ownerCode: shopOwners.ownerCode,
      eventType: ownerActivityEvents.eventType,
      description: ownerActivityEvents.description,
      createdAt: ownerActivityEvents.createdAt,
    })
    .from(ownerActivityEvents)
    .innerJoin(shopOwners, eq(ownerActivityEvents.ownerId, shopOwners.id))
    .orderBy(desc(ownerActivityEvents.createdAt))
    .limit(10);

  const recentAdminLogs = await db
    .select({
      id: adminActivityLogs.id,
      actorEmail: adminActivityLogs.actorEmail,
      actionType: adminActivityLogs.actionType,
      summary: adminActivityLogs.summary,
      createdAt: adminActivityLogs.createdAt,
    })
    .from(adminActivityLogs)
    .orderBy(desc(adminActivityLogs.createdAt))
    .limit(8);

  const [openTicketsCount] = await db
    .select({
      openTickets: sql<number>`count(*) filter (where ${supportTickets.status} in ('open', 'in_progress'))::int`,
    })
    .from(supportTickets);

  const [deviceCounts] = await db
    .select({
      activeDevices: sql<number>`count(*) filter (where ${ownerDevices.isActive} = true)::int`,
    })
    .from(ownerDevices)
    .where(isNull(ownerDevices.deletedAt));

  return {
    kpis: {
      totalShopOwners: ownerCounts?.totalOwners ?? 0,
      activeOwners: ownerCounts?.activeOwners ?? 0,
      activeSubscriptions: subCounts?.activeSubscriptions ?? 0,
      expiredSubscriptions: subCounts?.expiredSubscriptions ?? 0,
      monthlyRevenueInPaise: Number(paymentTotals?.monthlyRevenueInPaise ?? 0),
      totalPayments: paymentTotals?.totalSuccessfulPayments ?? 0,
      newRegistrations: ownerCounts?.newRegistrations ?? 0,
      expiringSoon: subCounts?.expiringSoon ?? 0,
      openSupportTickets: openTicketsCount?.openTickets ?? 0,
      activeDevices: deviceCounts?.activeDevices ?? 0,
    },
    charts: {
      monthlyRevenue: monthlyRevenueRows.map((r) => ({
        month: r.month,
        label: r.label,
        revenueInPaise: Number(r.revenueInPaise),
        successCount: r.successCount,
        failedCount: r.failedCount,
      })),
      newRegistrations: registrationRows,
      subscriptionSplit: {
        active: subCounts?.activeSubscriptions ?? 0,
        expired: subCounts?.expiredSubscriptions ?? 0,
        expiringSoon: subCounts?.expiringSoon ?? 0,
      },
      subscriptionGrowth: subscriptionMonthlyGrowth,
      paymentOutcome: {
        successful: paymentTotals?.totalSuccessfulPayments ?? 0,
        failed: paymentTotals?.failedPayments ?? 0,
        pending: paymentTotals?.pendingPayments ?? 0,
      },
    },
    recentActivity: [
      ...recentOwnerEvents.map((e) => ({
        id: e.id,
        source: "owner" as const,
        type: e.eventType,
        title: `${e.ownerName || e.ownerCode}`,
        description: e.description,
        createdAt: e.createdAt.toISOString(),
      })),
      ...recentAdminLogs.map((l) => ({
        id: l.id,
        source: "admin" as const,
        type: l.actionType,
        title: l.actorEmail || "Admin",
        description: l.summary,
        createdAt: l.createdAt.toISOString(),
      })),
    ]
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, 12),
  };
}

export async function getFullAnalyticsData(range: AnalyticsRange, fromStr?: string | null, toStr?: string | null) {
  const db = getDb();
  const { start, end } = resolveDateRange(range, fromStr, toStr);
  const now = new Date();

  const [ownerStats] = await db
    .select({
      totalOwners: sql<number>`count(*)::int`,
      activeOwners: sql<number>`count(*) filter (where ${shopOwners.accountStatus} = 'active')::int`,
      newRegistrations: sql<number>`count(*) filter (where ${shopOwners.registeredAt} >= ${start} and ${shopOwners.registeredAt} <= ${end})::int`,
    })
    .from(shopOwners)
    .where(isNull(shopOwners.deletedAt));

  const [paymentStats] = await db
    .select({
      totalCollectedInPaise: sql<number>`coalesce(sum(${paymentTransactions.amountInPaise}) filter (where ${paymentTransactions.status} = 'successful' and ${paymentTransactions.createdAt} >= ${start} and ${paymentTransactions.createdAt} <= ${end}), 0)::bigint`,
      totalRefundsInPaise: sql<number>`coalesce(sum(coalesce(${paymentTransactions.refundAmountInPaise}, ${paymentTransactions.amountInPaise})) filter (where ${paymentTransactions.status} = 'refunded' and ${paymentTransactions.createdAt} >= ${start} and ${paymentTransactions.createdAt} <= ${end}), 0)::bigint`,
      successCount: sql<number>`count(*) filter (where ${paymentTransactions.status} = 'successful' and ${paymentTransactions.createdAt} >= ${start} and ${paymentTransactions.createdAt} <= ${end})::int`,
      failedCount: sql<number>`count(*) filter (where ${paymentTransactions.status} = 'failed' and ${paymentTransactions.createdAt} >= ${start} and ${paymentTransactions.createdAt} <= ${end})::int`,
      refundCount: sql<number>`count(*) filter (where ${paymentTransactions.status} = 'refunded' and ${paymentTransactions.createdAt} >= ${start} and ${paymentTransactions.createdAt} <= ${end})::int`,
    })
    .from(paymentTransactions);

  const revenueByCycle = await db
    .select({
      billingCycle: subscriptionPlans.billingCycle,
      planName: subscriptionPlans.name,
      revenueInPaise: sql<number>`coalesce(sum(${paymentTransactions.amountInPaise}), 0)::bigint`,
      count: sql<number>`count(*)::int`,
    })
    .from(paymentTransactions)
    .innerJoin(subscriptionPlans, eq(paymentTransactions.planId, subscriptionPlans.id))
    .where(
      and(
        eq(paymentTransactions.status, "successful"),
        gte(paymentTransactions.createdAt, start),
        lte(paymentTransactions.createdAt, end)
      )
    )
    .groupBy(subscriptionPlans.billingCycle, subscriptionPlans.name);

  const subDistribution = await db
    .select({
      status: subscriptions.status,
      count: sql<number>`count(*)::int`,
    })
    .from(subscriptions)
    .groupBy(subscriptions.status);

  const planPopularity = await db
    .select({
      planCode: subscriptionPlans.code,
      planName: subscriptionPlans.name,
      count: sql<number>`count(*)::int`,
    })
    .from(subscriptions)
    .innerJoin(subscriptionPlans, eq(subscriptions.planId, subscriptionPlans.id))
    .groupBy(subscriptionPlans.code, subscriptionPlans.name);

  // Calculate renewal, cancellation, and trial-to-paid conversion rates from real rows
  const ownerSubCounts = await db
    .select({
      ownerId: subscriptions.ownerId,
      totalSubs: sql<number>`count(*)::int`,
      paidSubs: sql<number>`count(*) filter (where ${subscriptions.amountInPaise} > 0)::int`,
      trialSubs: sql<number>`count(*) filter (where ${subscriptions.status} = 'free_trial' or ${subscriptions.amountInPaise} = 0)::int`,
      cancelledSubs: sql<number>`count(*) filter (where ${subscriptions.status} = 'cancelled')::int`,
    })
    .from(subscriptions)
    .groupBy(subscriptions.ownerId);

  const totalSubRows = subDistribution.reduce((acc, r) => acc + r.count, 0);
  const cancelledTotal = subDistribution.find((r) => r.status === "cancelled")?.count ?? 0;
  const expiredTotal = subDistribution.find((r) => r.status === "expired")?.count ?? 0;
  const ownersWithPaid = ownerSubCounts.filter((o) => o.paidSubs > 0).length;
  const ownersWithMultiplePaid = ownerSubCounts.filter((o) => o.paidSubs > 1).length;
  const ownersWithTrial = ownerSubCounts.filter((o) => o.trialSubs > 0).length;
  const convertedFromTrial = ownerSubCounts.filter((o) => o.trialSubs > 0 && o.paidSubs > 0).length;

  const renewalRate = ownersWithPaid > 0 ? Math.round((ownersWithMultiplePaid / ownersWithPaid) * 100) : 0;
  const cancellationRate = totalSubRows > 0 ? Math.round((cancelledTotal / totalSubRows) * 100) : 0;
  const trialConversionRate = ownersWithTrial > 0 ? Math.round((convertedFromTrial / ownersWithTrial) * 100) : 0;

  const monthlyRevenueSeries = await db
    .select({
      label: sql<string>`to_char(date_trunc('month', ${paymentTransactions.createdAt}), 'Mon YY')`,
      sortKey: sql<string>`to_char(date_trunc('month', ${paymentTransactions.createdAt}), 'YYYY-MM')`,
      revenueInPaise: sql<number>`coalesce(sum(${paymentTransactions.amountInPaise}) filter (where ${paymentTransactions.status} = 'successful'), 0)::bigint`,
    })
    .from(paymentTransactions)
    .where(and(gte(paymentTransactions.createdAt, start), lte(paymentTransactions.createdAt, end)))
    .groupBy(sql`1, 2`)
    .orderBy(sql`2`);

  const registrationSeries = await db
    .select({
      label: sql<string>`to_char(date_trunc('day', ${shopOwners.registeredAt}), 'DD Mon')`,
      sortKey: sql<string>`to_char(date_trunc('day', ${shopOwners.registeredAt}), 'YYYY-MM-DD')`,
      count: sql<number>`count(*)::int`,
    })
    .from(shopOwners)
    .where(and(isNull(shopOwners.deletedAt), gte(shopOwners.registeredAt, start), lte(shopOwners.registeredAt, end)))
    .groupBy(sql`1, 2`)
    .orderBy(sql`2`);

  const monthlyCycleRev = revenueByCycle
    .filter((r) => r.billingCycle === "monthly")
    .reduce((sum, r) => sum + Number(r.revenueInPaise), 0);
  const yearlyCycleRev = revenueByCycle
    .filter((r) => r.billingCycle === "yearly")
    .reduce((sum, r) => sum + Number(r.revenueInPaise), 0);

  const totalPaymentAttempts = (paymentStats?.successCount ?? 0) + (paymentStats?.failedCount ?? 0);
  const paymentSuccessRate =
    totalPaymentAttempts > 0
      ? Math.round(((paymentStats?.successCount ?? 0) / totalPaymentAttempts) * 100)
      : 0;

  // Keep shop count reference so shops import stays purposeful
  const [shopTotal] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(shops)
    .where(isNull(shops.deletedAt));

  return {
    range: {
      preset: range,
      start: start.toISOString(),
      end: end.toISOString(),
      generatedAt: now.toISOString(),
    },
    metrics: {
      totalRegisteredOwners: ownerStats?.totalOwners ?? 0,
      newRegistrations: ownerStats?.newRegistrations ?? 0,
      activeOwners: ownerStats?.activeOwners ?? 0,
      totalRegisteredShops: shopTotal?.count ?? 0,
      monthlySubscriptionRevenueInPaise: monthlyCycleRev,
      yearlySubscriptionRevenueInPaise: yearlyCycleRev,
      totalCollectedPaymentsInPaise: Number(paymentStats?.totalCollectedInPaise ?? 0),
      refundsInPaise: Number(paymentStats?.totalRefundsInPaise ?? 0),
      refundCount: paymentStats?.refundCount ?? 0,
      renewalRatePercent: renewalRate,
      cancellationRatePercent: cancellationRate,
      expiredSubscriptions: expiredTotal,
      trialToPaidConversionPercent: trialConversionRate,
      paymentSuccessRatePercent: paymentSuccessRate,
    },
    charts: {
      monthlyRevenue: monthlyRevenueSeries.map((m) => ({
        label: m.label,
        revenueInPaise: Number(m.revenueInPaise),
      })),
      registrationGrowth: registrationSeries.map((r) => ({
        label: r.label,
        count: r.count,
      })),
      subscriptionDistribution: subDistribution,
      paymentOutcome: {
        successful: paymentStats?.successCount ?? 0,
        failed: paymentStats?.failedCount ?? 0,
        refunded: paymentStats?.refundCount ?? 0,
      },
      planPopularity,
    },
  };
}
