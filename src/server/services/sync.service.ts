import { and, count, desc, eq, gt, isNull, lte, sql } from "drizzle-orm";
import type { z } from "zod";
import { getDb } from "@/server/db";
import {
  ownerDevices,
  shopBills,
  shopCloudSnapshots,
  shopCustomers,
  shopOwners,
  shopProducts,
  shops,
  shopUdhaarEntries,
} from "@/server/db/schema";
import type { androidSyncPushSchema } from "@/server/validators/schemas";
import { recordOwnerActivityEvent } from "./audit";

export type SyncPushInput = z.infer<typeof androidSyncPushSchema>;

export function parseSyncTimestamp(
  value: string | number | null | undefined,
  fallback: Date
): Date {
  if (value === null || value === undefined || value === "") {
    return fallback;
  }
  const parsed = typeof value === "number" ? new Date(value) : new Date(value);
  return Number.isNaN(parsed.getTime()) ? fallback : parsed;
}

export function resolveSyncDeletedAt(
  deleted: boolean | undefined,
  deletedAt: string | number | null | undefined,
  now: Date
): Date | null {
  if (deleted) {
    return parseSyncTimestamp(deletedAt, now);
  }
  if (deletedAt !== null && deletedAt !== undefined && deletedAt !== "") {
    return parseSyncTimestamp(deletedAt, now);
  }
  return null;
}

async function countActiveShopRecords(ownerId: string) {
  const db = getDb();
  const [prodCount, custCount, billCount, udhaarCount] = await Promise.all([
    db
      .select({ value: count() })
      .from(shopProducts)
      .where(and(eq(shopProducts.ownerId, ownerId), isNull(shopProducts.deletedAt))),
    db
      .select({ value: count() })
      .from(shopCustomers)
      .where(and(eq(shopCustomers.ownerId, ownerId), isNull(shopCustomers.deletedAt))),
    db
      .select({ value: count() })
      .from(shopBills)
      .where(and(eq(shopBills.ownerId, ownerId), isNull(shopBills.deletedAt))),
    db
      .select({ value: count() })
      .from(shopUdhaarEntries)
      .where(and(eq(shopUdhaarEntries.ownerId, ownerId), isNull(shopUdhaarEntries.deletedAt))),
  ]);

  return {
    products: Number(prodCount[0]?.value ?? 0),
    customers: Number(custCount[0]?.value ?? 0),
    bills: Number(billCount[0]?.value ?? 0),
    udhaarEntries: Number(udhaarCount[0]?.value ?? 0),
  };
}

export async function pushOwnerShopData(params: {
  ownerId: string;
  input: SyncPushInput;
  ipAddress: string;
}) {
  const db = getDb();
  const now = new Date();
  const { ownerId, input } = params;

  if (input.owner?.fullName) {
    await db
      .update(shopOwners)
      .set({
        fullName: input.owner.fullName.trim(),
        lastActiveAt: now,
        updatedAt: now,
      })
      .where(eq(shopOwners.id, ownerId));
  } else {
    await db
      .update(shopOwners)
      .set({ lastActiveAt: now, updatedAt: now })
      .where(eq(shopOwners.id, ownerId));
  }

  if (input.shop && Object.keys(input.shop).length > 0) {
    const [existingShop] = await db
      .select()
      .from(shops)
      .where(and(eq(shops.ownerId, ownerId), isNull(shops.deletedAt)))
      .limit(1);

    if (existingShop) {
      await db
        .update(shops)
        .set({
          ...(input.shop.shopName !== undefined ? { shopName: input.shop.shopName.trim() } : {}),
          ...(input.shop.shopType !== undefined ? { shopType: input.shop.shopType } : {}),
          ...(input.shop.shopAddress !== undefined ? { shopAddress: input.shop.shopAddress } : {}),
          ...(input.shop.city !== undefined ? { city: input.shop.city } : {}),
          ...(input.shop.state !== undefined ? { state: input.shop.state } : {}),
          ...(input.shop.pinCode !== undefined ? { pinCode: input.shop.pinCode } : {}),
          ...(input.shop.gstin !== undefined ? { gstin: input.shop.gstin ?? null } : {}),
          ...(input.shop.contactNumber !== undefined
            ? { contactNumber: input.shop.contactNumber ?? null }
            : {}),
          ...(input.shop.upiId !== undefined ? { upiId: input.shop.upiId?.trim() || null } : {}),
          ...(input.shop.shopTimings !== undefined
            ? { shopTimings: input.shop.shopTimings.trim() || existingShop.shopTimings }
            : {}),
          ...(input.shop.shopTagline !== undefined
            ? { shopTagline: input.shop.shopTagline.trim() }
            : {}),
          updatedAt: now,
        })
        .where(eq(shops.id, existingShop.id));
    } else if (input.shop.shopName) {
      await db.insert(shops).values({
        ownerId,
        shopName: input.shop.shopName.trim(),
        shopType: input.shop.shopType ?? "Retail Store",
        shopAddress: input.shop.shopAddress ?? "",
        city: input.shop.city ?? "",
        state: input.shop.state ?? "",
        pinCode: input.shop.pinCode ?? "",
        gstin: input.shop.gstin ?? null,
        contactNumber: input.shop.contactNumber ?? null,
        upiId: input.shop.upiId?.trim() || null,
        shopTimings: input.shop.shopTimings?.trim() || "9:00 AM - 9:00 PM",
        shopTagline: input.shop.shopTagline?.trim() || "",
        isPrimary: true,
      });
    }
  }

  for (const p of input.products) {
    const clientUpdatedAt = parseSyncTimestamp(p.clientUpdatedAt, now);
    const deletedAt = resolveSyncDeletedAt(p.deleted, p.deletedAt, now);
    await db
      .insert(shopProducts)
      .values({
        ownerId,
        clientProductId: p.clientProductId,
        name: p.name.trim(),
        sku: p.sku.trim(),
        barcode: p.barcode.trim(),
        category: p.category.trim() || "General",
        unit: p.unit.trim() || "pcs",
        purchasePriceInPaise: p.purchasePriceInPaise,
        sellingPriceInPaise: p.sellingPriceInPaise,
        mrpInPaise: p.mrpInPaise,
        gstPercent: p.gstPercent,
        stockQuantity: p.stockQuantity,
        lowStockThreshold: p.lowStockThreshold,
        isActive: p.isActive,
        clientUpdatedAt,
        deletedAt,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: [shopProducts.ownerId, shopProducts.clientProductId],
        set: {
          name: p.name.trim(),
          sku: p.sku.trim(),
          barcode: p.barcode.trim(),
          category: p.category.trim() || "General",
          unit: p.unit.trim() || "pcs",
          purchasePriceInPaise: p.purchasePriceInPaise,
          sellingPriceInPaise: p.sellingPriceInPaise,
          mrpInPaise: p.mrpInPaise,
          gstPercent: p.gstPercent,
          stockQuantity: p.stockQuantity,
          lowStockThreshold: p.lowStockThreshold,
          isActive: p.isActive,
          clientUpdatedAt,
          deletedAt,
          updatedAt: now,
        },
      });
  }

  for (const c of input.customers) {
    const clientUpdatedAt = parseSyncTimestamp(c.clientUpdatedAt, now);
    const deletedAt = resolveSyncDeletedAt(c.deleted, c.deletedAt, now);
    await db
      .insert(shopCustomers)
      .values({
        ownerId,
        clientCustomerId: c.clientCustomerId,
        fullName: c.fullName.trim(),
        phoneNumber: c.phoneNumber.trim(),
        address: c.address.trim(),
        udhaarBalanceInPaise: c.udhaarBalanceInPaise,
        creditLimitInPaise: c.creditLimitInPaise,
        notes: c.notes.trim(),
        clientUpdatedAt,
        deletedAt,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: [shopCustomers.ownerId, shopCustomers.clientCustomerId],
        set: {
          fullName: c.fullName.trim(),
          phoneNumber: c.phoneNumber.trim(),
          address: c.address.trim(),
          udhaarBalanceInPaise: c.udhaarBalanceInPaise,
          creditLimitInPaise: c.creditLimitInPaise,
          notes: c.notes.trim(),
          clientUpdatedAt,
          deletedAt,
          updatedAt: now,
        },
      });
  }

  for (const b of input.bills) {
    const billedAt = parseSyncTimestamp(b.billedAt, now);
    const clientUpdatedAt = parseSyncTimestamp(b.clientUpdatedAt, now);
    const deletedAt = resolveSyncDeletedAt(b.deleted, b.deletedAt, now);
    await db
      .insert(shopBills)
      .values({
        ownerId,
        clientBillId: b.clientBillId,
        billNumber: b.billNumber.trim(),
        clientCustomerId: b.clientCustomerId ?? null,
        customerName: b.customerName.trim() || "Walk-in Customer",
        customerPhone: b.customerPhone.trim(),
        subtotalInPaise: b.subtotalInPaise,
        discountInPaise: b.discountInPaise,
        gstInPaise: b.gstInPaise,
        totalInPaise: b.totalInPaise,
        paidAmountInPaise: b.paidAmountInPaise,
        udhaarAmountInPaise: b.udhaarAmountInPaise,
        paymentMode: b.paymentMode,
        status: b.status,
        items: b.items,
        billedAt,
        clientUpdatedAt,
        deletedAt,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: [shopBills.ownerId, shopBills.clientBillId],
        set: {
          billNumber: b.billNumber.trim(),
          clientCustomerId: b.clientCustomerId ?? null,
          customerName: b.customerName.trim() || "Walk-in Customer",
          customerPhone: b.customerPhone.trim(),
          subtotalInPaise: b.subtotalInPaise,
          discountInPaise: b.discountInPaise,
          gstInPaise: b.gstInPaise,
          totalInPaise: b.totalInPaise,
          paidAmountInPaise: b.paidAmountInPaise,
          udhaarAmountInPaise: b.udhaarAmountInPaise,
          paymentMode: b.paymentMode,
          status: b.status,
          items: b.items,
          billedAt,
          clientUpdatedAt,
          deletedAt,
          updatedAt: now,
        },
      });
  }

  for (const u of input.udhaarEntries) {
    const recordedAt = parseSyncTimestamp(u.recordedAt, now);
    const clientUpdatedAt = parseSyncTimestamp(u.clientUpdatedAt, now);
    const deletedAt = resolveSyncDeletedAt(u.deleted, u.deletedAt, now);
    await db
      .insert(shopUdhaarEntries)
      .values({
        ownerId,
        clientEntryId: u.clientEntryId,
        clientCustomerId: u.clientCustomerId,
        clientBillId: u.clientBillId ?? null,
        entryType: u.entryType,
        amountInPaise: u.amountInPaise,
        paymentMode: u.paymentMode,
        note: u.note.trim(),
        recordedAt,
        clientUpdatedAt,
        deletedAt,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: [shopUdhaarEntries.ownerId, shopUdhaarEntries.clientEntryId],
        set: {
          clientCustomerId: u.clientCustomerId,
          clientBillId: u.clientBillId ?? null,
          entryType: u.entryType,
          amountInPaise: u.amountInPaise,
          paymentMode: u.paymentMode,
          note: u.note.trim(),
          recordedAt,
          clientUpdatedAt,
          deletedAt,
          updatedAt: now,
        },
      });
  }

  const [existingSnap] = await db
    .select()
    .from(shopCloudSnapshots)
    .where(eq(shopCloudSnapshots.ownerId, ownerId))
    .limit(1);

  const mergedSettings =
    input.appSettings !== undefined
      ? { ...(existingSnap?.appSettings ?? {}), ...input.appSettings }
      : existingSnap?.appSettings ?? {};

  const totals = await countActiveShopRecords(ownerId);

  await db
    .insert(shopCloudSnapshots)
    .values({
      ownerId,
      appSettings: mergedSettings,
      deviceIdentifier: input.deviceIdentifier ?? null,
      appVersion: input.appVersion ?? null,
      syncedProductCount: totals.products,
      syncedCustomerCount: totals.customers,
      syncedBillCount: totals.bills,
      syncedUdhaarCount: totals.udhaarEntries,
      lastSyncedAt: now,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: shopCloudSnapshots.ownerId,
      set: {
        appSettings: mergedSettings,
        ...(input.deviceIdentifier !== undefined ? { deviceIdentifier: input.deviceIdentifier } : {}),
        ...(input.appVersion !== undefined ? { appVersion: input.appVersion } : {}),
        syncedProductCount: totals.products,
        syncedCustomerCount: totals.customers,
        syncedBillCount: totals.bills,
        syncedUdhaarCount: totals.udhaarEntries,
        lastSyncedAt: now,
        updatedAt: now,
      },
    });

  if (input.deviceIdentifier) {
    await db
      .update(ownerDevices)
      .set({ lastSyncAt: now, lastActiveAt: now, updatedAt: now })
      .where(
        and(
          eq(ownerDevices.ownerId, ownerId),
          eq(ownerDevices.deviceIdentifier, input.deviceIdentifier)
        )
      );
  }

  const batchCount =
    input.products.length +
    input.customers.length +
    input.bills.length +
    input.udhaarEntries.length;

  if (batchCount > 0 || input.appSettings !== undefined) {
    await recordOwnerActivityEvent({
      ownerId,
      eventType: "shop_data_synced",
      description: `Cloud synced ${input.products.length} products, ${input.customers.length} customers, ${input.bills.length} bills, ${input.udhaarEntries.length} udhaar entries`,
      ipAddress: params.ipAddress,
    });
  }

  return {
    syncedAt: now.toISOString(),
    batchCounts: {
      products: input.products.length,
      customers: input.customers.length,
      bills: input.bills.length,
      udhaarEntries: input.udhaarEntries.length,
    },
    totals,
  };
}

export async function pullOwnerShopData(params: {
  ownerId: string;
  since?: string | null;
}) {
  const db = getDb();
  const now = new Date();
  const sinceDate = params.since ? new Date(params.since) : null;
  const isIncremental = Boolean(sinceDate && !Number.isNaN(sinceDate.getTime()));

  const [owner] = await db
    .select({
      id: shopOwners.id,
      ownerCode: shopOwners.ownerCode,
      fullName: shopOwners.fullName,
      countryCode: shopOwners.countryCode,
      mobileNumber: shopOwners.mobileNumber,
      fullMobile: shopOwners.fullMobile,
      email: shopOwners.email,
      emailVerified: shopOwners.emailVerified,
      accountStatus: shopOwners.accountStatus,
      verificationStatus: shopOwners.verificationStatus,
    })
    .from(shopOwners)
    .where(eq(shopOwners.id, params.ownerId))
    .limit(1);

  const [shop] = await db
    .select()
    .from(shops)
    .where(and(eq(shops.ownerId, params.ownerId), isNull(shops.deletedAt)))
    .limit(1);

  const [snapshot] = await db
    .select()
    .from(shopCloudSnapshots)
    .where(eq(shopCloudSnapshots.ownerId, params.ownerId))
    .limit(1);

  const prodWhere =
    isIncremental && sinceDate
      ? and(eq(shopProducts.ownerId, params.ownerId), gt(shopProducts.updatedAt, sinceDate))
      : and(eq(shopProducts.ownerId, params.ownerId), isNull(shopProducts.deletedAt));

  const custWhere =
    isIncremental && sinceDate
      ? and(eq(shopCustomers.ownerId, params.ownerId), gt(shopCustomers.updatedAt, sinceDate))
      : and(eq(shopCustomers.ownerId, params.ownerId), isNull(shopCustomers.deletedAt));

  const billWhere =
    isIncremental && sinceDate
      ? and(eq(shopBills.ownerId, params.ownerId), gt(shopBills.updatedAt, sinceDate))
      : and(eq(shopBills.ownerId, params.ownerId), isNull(shopBills.deletedAt));

  const udhaarWhere =
    isIncremental && sinceDate
      ? and(
          eq(shopUdhaarEntries.ownerId, params.ownerId),
          gt(shopUdhaarEntries.updatedAt, sinceDate)
        )
      : and(eq(shopUdhaarEntries.ownerId, params.ownerId), isNull(shopUdhaarEntries.deletedAt));

  const [products, customers, bills, udhaarEntries, totals] = await Promise.all([
    db.select().from(shopProducts).where(prodWhere).orderBy(desc(shopProducts.updatedAt)),
    db.select().from(shopCustomers).where(custWhere).orderBy(desc(shopCustomers.updatedAt)),
    db.select().from(shopBills).where(billWhere).orderBy(desc(shopBills.billedAt)),
    db
      .select()
      .from(shopUdhaarEntries)
      .where(udhaarWhere)
      .orderBy(desc(shopUdhaarEntries.recordedAt)),
    countActiveShopRecords(params.ownerId),
  ]);

  return {
    serverTimestamp: now.toISOString(),
    incremental: isIncremental,
    owner: owner ?? null,
    shop: shop ?? null,
    appSettings: snapshot?.appSettings ?? {},
    lastSyncedAt: snapshot?.lastSyncedAt?.toISOString() ?? null,
    products,
    customers,
    bills,
    udhaarEntries,
    totals,
  };
}

export async function getOwnerSyncedRetailSummary(ownerId: string) {
  const db = getDb();

  const [snapshot, products, customers, bills, udhaarEntries, totals] = await Promise.all([
    db
      .select()
      .from(shopCloudSnapshots)
      .where(eq(shopCloudSnapshots.ownerId, ownerId))
      .limit(1)
      .then((rows) => rows[0] ?? null),
    db
      .select()
      .from(shopProducts)
      .where(and(eq(shopProducts.ownerId, ownerId), isNull(shopProducts.deletedAt)))
      .orderBy(desc(shopProducts.updatedAt))
      .limit(100),
    db
      .select()
      .from(shopCustomers)
      .where(and(eq(shopCustomers.ownerId, ownerId), isNull(shopCustomers.deletedAt)))
      .orderBy(desc(shopCustomers.udhaarBalanceInPaise), desc(shopCustomers.updatedAt))
      .limit(100),
    db
      .select()
      .from(shopBills)
      .where(and(eq(shopBills.ownerId, ownerId), isNull(shopBills.deletedAt)))
      .orderBy(desc(shopBills.billedAt))
      .limit(100),
    db
      .select()
      .from(shopUdhaarEntries)
      .where(and(eq(shopUdhaarEntries.ownerId, ownerId), isNull(shopUdhaarEntries.deletedAt)))
      .orderBy(desc(shopUdhaarEntries.recordedAt))
      .limit(100),
    countActiveShopRecords(ownerId),
  ]);

  const [billAgg, udhaarAgg, lowStockAgg] = await Promise.all([
    db
      .select({
        totalBilledInPaise: sql<number>`COALESCE(SUM(${shopBills.totalInPaise}), 0)`,
      })
      .from(shopBills)
      .where(and(eq(shopBills.ownerId, ownerId), isNull(shopBills.deletedAt))),
    db
      .select({
        totalUdhaarPendingInPaise: sql<number>`COALESCE(SUM(GREATEST(${shopCustomers.udhaarBalanceInPaise}, 0)), 0)`,
      })
      .from(shopCustomers)
      .where(and(eq(shopCustomers.ownerId, ownerId), isNull(shopCustomers.deletedAt))),
    db
      .select({ value: count() })
      .from(shopProducts)
      .where(
        and(
          eq(shopProducts.ownerId, ownerId),
          isNull(shopProducts.deletedAt),
          eq(shopProducts.isActive, true),
          lte(shopProducts.stockQuantity, shopProducts.lowStockThreshold)
        )
      ),
  ]);

  return {
    lastSyncedAt: snapshot?.lastSyncedAt?.toISOString() ?? null,
    appSettings: snapshot?.appSettings ?? {},
    counts: totals,
    kpis: {
      totalBilledInPaise: Number(billAgg[0]?.totalBilledInPaise ?? 0),
      totalUdhaarPendingInPaise: Number(udhaarAgg[0]?.totalUdhaarPendingInPaise ?? 0),
      lowStockCount: Number(lowStockAgg[0]?.value ?? 0),
    },
    products,
    customers,
    bills,
    udhaarEntries,
  };
}
