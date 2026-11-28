import { NextResponse } from "next/server";
import { and, desc, eq, gte, ilike, isNull, lte, or, sql } from "drizzle-orm";
import { getDb } from "@/server/db";
import { shopOwners, shops, subscriptions, subscriptionPlans } from "@/server/db/schema";
import { apiOk, handleApiError, requireAdmin } from "@/server/auth/guards";
import { toCsv } from "@/lib/utils";
import { computeEffectiveStatus } from "@/server/services/subscription.service";

export async function GET(request: Request) {
  try {
    await requireAdmin(request, "owners.read");
    const db = getDb();
    const url = new URL(request.url);

    const search = url.searchParams.get("search")?.trim() || "";
    const statusFilter = url.searchParams.get("accountStatus") || "";
    const subStatusFilter = url.searchParams.get("subscriptionStatus") || "";
    const planFilter = url.searchParams.get("planCode") || "";
    const regFrom = url.searchParams.get("from");
    const regTo = url.searchParams.get("to");
    const sortBy = url.searchParams.get("sortBy") || "registeredAt";
    const sortDir = url.searchParams.get("sortDir") === "asc" ? "asc" : "desc";
    const page = Math.max(1, Number(url.searchParams.get("page") || 1));
    const pageSize = Math.min(100, Math.max(1, Number(url.searchParams.get("pageSize") || 20)));
    const isCsv = url.searchParams.get("export") === "csv";

    const conditions = [isNull(shopOwners.deletedAt)];

    if (statusFilter) {
      conditions.push(eq(shopOwners.accountStatus, statusFilter as typeof shopOwners.accountStatus.enumValues[number]));
    }
    if (regFrom) {
      conditions.push(gte(shopOwners.registeredAt, new Date(regFrom)));
    }
    if (regTo) {
      conditions.push(lte(shopOwners.registeredAt, new Date(regTo)));
    }
    if (search) {
      const pattern = `%${search}%`;
      conditions.push(
        or(
          ilike(shopOwners.fullName, pattern),
          ilike(shopOwners.mobileNumber, pattern),
          ilike(shopOwners.fullMobile, pattern),
          ilike(shopOwners.ownerCode, pattern),
          ilike(shopOwners.email, pattern),
          ilike(shops.shopName, pattern)
        )!
      );
    }

    const orderCol =
      sortBy === "fullName"
        ? shopOwners.fullName
        : sortBy === "lastActiveAt"
          ? shopOwners.lastActiveAt
          : shopOwners.registeredAt;

    const ownerRows = await db
      .select({
        owner: shopOwners,
        shopName: shops.shopName,
        shopCity: shops.city,
        shopState: shops.state,
      })
      .from(shopOwners)
      .leftJoin(shops, and(eq(shops.ownerId, shopOwners.id), eq(shops.isPrimary, true), isNull(shops.deletedAt)))
      .where(and(...conditions))
      .orderBy(sortDir === "asc" ? orderCol : desc(orderCol));

    // Fetch latest subscription per owner
    const subRows = await db
      .select({
        ownerId: subscriptions.ownerId,
        status: subscriptions.status,
        expiryDate: subscriptions.expiryDate,
        planName: subscriptionPlans.name,
        planCode: subscriptionPlans.code,
        createdAt: subscriptions.createdAt,
      })
      .from(subscriptions)
      .innerJoin(subscriptionPlans, eq(subscriptions.planId, subscriptionPlans.id))
      .orderBy(desc(subscriptions.createdAt));

    const latestSubMap = new Map<
      string,
      { status: string; planName: string; planCode: string; expiryDate: string }
    >();
    const now = new Date();
    for (const s of subRows) {
      if (!latestSubMap.has(s.ownerId)) {
        latestSubMap.set(s.ownerId, {
          status: computeEffectiveStatus(s.status, s.expiryDate, now),
          planName: s.planName,
          planCode: s.planCode,
          expiryDate: s.expiryDate.toISOString(),
        });
      }
    }

    let enriched = ownerRows.map((r) => {
      const sub = latestSubMap.get(r.owner.id);
      return {
        id: r.owner.id,
        ownerCode: r.owner.ownerCode,
        fullName: r.owner.fullName,
        mobileNumber: r.owner.fullMobile ?? "—",
        email: r.owner.email,
        emailVerified: r.owner.emailVerified,
        shopName: r.shopName || "Not configured",
        shopCity: r.shopCity || "",
        shopState: r.shopState || "",
        registeredAt: r.owner.registeredAt.toISOString(),
        lastActiveAt: r.owner.lastActiveAt?.toISOString() ?? null,
        accountStatus: r.owner.accountStatus,
        verificationStatus: r.owner.verificationStatus,
        subscriptionPlan: sub?.planName ?? "None",
        subscriptionPlanCode: sub?.planCode ?? null,
        subscriptionStatus: sub?.status ?? "expired",
        subscriptionExpiry: sub?.expiryDate ?? null,
      };
    });

    if (subStatusFilter) {
      enriched = enriched.filter((o) => o.subscriptionStatus === subStatusFilter);
    }
    if (planFilter) {
      enriched = enriched.filter((o) => o.subscriptionPlanCode === planFilter);
    }

    if (isCsv) {
      const csv = toCsv(
        [
          "Owner ID",
          "Owner Name",
          "Mobile",
          "Email",
          "Shop Name",
          "Registration Date",
          "Subscription Plan",
          "Subscription Status",
          "Last Active",
          "Account Status",
        ],
        enriched.map((o) => [
          o.ownerCode,
          o.fullName,
          o.mobileNumber ?? "",
          o.email ?? "",
          o.shopName,
          o.registeredAt,
          o.subscriptionPlan,
          o.subscriptionStatus,
          o.lastActiveAt ?? "",
          o.accountStatus,
        ])
      );
      return new NextResponse(csv, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="dukaanx-owners-${new Date().toISOString().slice(0, 10)}.csv"`,
        },
      });
    }

    const total = enriched.length;
    const offset = (page - 1) * pageSize;
    const items = enriched.slice(offset, offset + pageSize);

    // Count summary (avoid unused sql import lint)
    void sql;

    return apiOk({
      items,
      pagination: {
        page,
        pageSize,
        total,
        totalPages: Math.max(1, Math.ceil(total / pageSize)),
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
