import { and, desc, eq, ilike, isNull, or } from "drizzle-orm";
import { getDb } from "@/server/db";
import { supportTickets, shopOwners, shops } from "@/server/db/schema";
import { apiOk, handleApiError, requireAdmin } from "@/server/auth/guards";

export async function GET(request: Request) {
  try {
    await requireAdmin(request, "support.read");
    const db = getDb();
    const url = new URL(request.url);
    const search = url.searchParams.get("search")?.trim() || "";
    const status = url.searchParams.get("status") || "";
    const priority = url.searchParams.get("priority") || "";

    const conditions = [];
    if (status) {
      conditions.push(eq(supportTickets.status, status as typeof supportTickets.status.enumValues[number]));
    }
    if (priority) {
      conditions.push(eq(supportTickets.priority, priority as typeof supportTickets.priority.enumValues[number]));
    }
    if (search) {
      const pat = `%${search}%`;
      conditions.push(
        or(
          ilike(supportTickets.ticketNumber, pat),
          ilike(supportTickets.subject, pat),
          ilike(shopOwners.fullName, pat),
          ilike(shopOwners.fullMobile, pat),
          ilike(shops.shopName, pat)
        )!
      );
    }

    const rows = await db
      .select({
        ticket: supportTickets,
        ownerCode: shopOwners.ownerCode,
        ownerName: shopOwners.fullName,
        ownerMobile: shopOwners.fullMobile,
        shopName: shops.shopName,
      })
      .from(supportTickets)
      .innerJoin(shopOwners, eq(supportTickets.ownerId, shopOwners.id))
      .leftJoin(shops, and(eq(shops.ownerId, shopOwners.id), eq(shops.isPrimary, true), isNull(shops.deletedAt)))
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(supportTickets.lastReplyAt))
      .limit(200);

    return apiOk({
      items: rows.map((r) => ({
        ...r.ticket,
        ownerCode: r.ownerCode,
        ownerName: r.ownerName,
        ownerMobile: r.ownerMobile,
        shopName: r.shopName || "—",
      })),
    });
  } catch (error) {
    return handleApiError(error);
  }
}
