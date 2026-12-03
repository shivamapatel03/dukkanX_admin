import { eq, and, isNull } from "drizzle-orm";
import { getDb } from "@/server/db";
import { shopOwners, shops, ownerDevices, subscriptions, paymentTransactions, supportTickets } from "@/server/db/schema";
import { apiOk, handleApiError, requireOwner } from "@/server/auth/guards";
import { pullOwnerShopData } from "@/server/services/sync.service";

export async function GET(request: Request) {
  try {
    const authOwner = await requireOwner(request, { allowSuspended: true });
    const db = getDb();

    const [[owner], ownerShops, devices, subs, payments, tickets, syncedRetail] = await Promise.all([
      db.select().from(shopOwners).where(eq(shopOwners.id, authOwner.id)).limit(1),
      db.select().from(shops).where(and(eq(shops.ownerId, authOwner.id), isNull(shops.deletedAt))),
      db.select().from(ownerDevices).where(and(eq(ownerDevices.ownerId, authOwner.id), isNull(ownerDevices.deletedAt))),
      db.select().from(subscriptions).where(eq(subscriptions.ownerId, authOwner.id)),
      db.select().from(paymentTransactions).where(eq(paymentTransactions.ownerId, authOwner.id)),
      db.select().from(supportTickets).where(eq(supportTickets.ownerId, authOwner.id)),
      pullOwnerShopData({ ownerId: authOwner.id }),
    ]);

    return apiOk({
      exportedAt: new Date().toISOString(),
      note: "Complete DukaanX account and cloud-synced retail POS export.",
      owner,
      shops: ownerShops,
      devices,
      subscriptions: subs,
      payments,
      supportTickets: tickets,
      retailData: {
        lastSyncedAt: syncedRetail.lastSyncedAt,
        appSettings: syncedRetail.appSettings,
        categories: syncedRetail.categories,
        products: syncedRetail.products,
        customers: syncedRetail.customers,
        bills: syncedRetail.bills,
        udhaarEntries: syncedRetail.udhaarEntries,
        stockLogs: syncedRetail.stockLogs,
        totals: syncedRetail.totals,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
