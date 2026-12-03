import { NextResponse } from "next/server";
import { eq, and, isNull } from "drizzle-orm";
import { getDb } from "@/server/db";
import {
  shopOwners,
  shops,
  ownerDevices,
  subscriptions,
  paymentTransactions,
  supportTickets,
} from "@/server/db/schema";
import { ApiError, handleApiError, requireAdmin } from "@/server/auth/guards";
import { recordAdminAuditLog } from "@/server/services/audit";
import { pullOwnerShopData } from "@/server/services/sync.service";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdmin(request, "owners.read");
    const { id } = await context.params;
    const db = getDb();

    const [owner] = await db.select().from(shopOwners).where(eq(shopOwners.id, id)).limit(1);
    if (!owner) {
      throw new ApiError(404, "OWNER_NOT_FOUND", "Owner not found");
    }

    const [ownerShops, devices, subs, payments, tickets, syncedRetail] = await Promise.all([
      db.select().from(shops).where(and(eq(shops.ownerId, id), isNull(shops.deletedAt))),
      db.select().from(ownerDevices).where(and(eq(ownerDevices.ownerId, id), isNull(ownerDevices.deletedAt))),
      db.select().from(subscriptions).where(eq(subscriptions.ownerId, id)),
      db.select().from(paymentTransactions).where(eq(paymentTransactions.ownerId, id)),
      db.select().from(supportTickets).where(eq(supportTickets.ownerId, id)),
      pullOwnerShopData({ ownerId: id }),
    ]);

    await recordAdminAuditLog({
      adminUserId: admin.id,
      actorEmail: admin.email,
      actionType: "owner_data_exported",
      targetType: "shop_owner",
      targetId: id,
      targetOwnerId: id,
      summary: `Exported platform and synced retail POS records for owner ${owner.ownerCode}`,
      request,
    });

    return new NextResponse(
      JSON.stringify(
        {
          exportedAt: new Date().toISOString(),
          scope: "Complete platform + cloud-synced retail POS records.",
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
        },
        null,
        2
      ),
      {
        status: 200,
        headers: {
          "Content-Type": "application/json",
          "Content-Disposition": `attachment; filename="${owner.ownerCode}-export.json"`,
        },
      }
    );
  } catch (error) {
    return handleApiError(error);
  }
}
