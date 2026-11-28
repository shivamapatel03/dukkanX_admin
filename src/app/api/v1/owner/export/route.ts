import { eq, and, isNull } from "drizzle-orm";
import { getDb } from "@/server/db";
import { shopOwners, shops, ownerDevices, subscriptions, paymentTransactions, supportTickets } from "@/server/db/schema";
import { apiOk, handleApiError, requireOwner } from "@/server/auth/guards";

export async function GET(request: Request) {
  try {
    const authOwner = await requireOwner(request, { allowSuspended: true });
    const db = getDb();

    const [owner] = await db.select().from(shopOwners).where(eq(shopOwners.id, authOwner.id)).limit(1);
    const ownerShops = await db.select().from(shops).where(and(eq(shops.ownerId, authOwner.id), isNull(shops.deletedAt)));
    const devices = await db.select().from(ownerDevices).where(and(eq(ownerDevices.ownerId, authOwner.id), isNull(ownerDevices.deletedAt)));
    const subs = await db.select().from(subscriptions).where(eq(subscriptions.ownerId, authOwner.id));
    const payments = await db.select().from(paymentTransactions).where(eq(paymentTransactions.ownerId, authOwner.id));
    const tickets = await db.select().from(supportTickets).where(eq(supportTickets.ownerId, authOwner.id));

    return apiOk({
      exportedAt: new Date().toISOString(),
      note: "This export covers central platform account data only. Local retail POS data resides solely on your Android device.",
      owner,
      shops: ownerShops,
      devices,
      subscriptions: subs,
      payments,
      supportTickets: tickets,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
