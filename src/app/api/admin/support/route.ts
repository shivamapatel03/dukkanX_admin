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
          ilike(supportTickets.contactName, pat),
          ilike(supportTickets.contactPhone, pat),
          ilike(supportTickets.contactEmail, pat),
          ilike(shopOwners.fullName, pat),
          ilike(shopOwners.email, pat),
          ilike(shops.shopName, pat)
        )!
      );
    }

    const rows = await db
      .select({
        ticket: supportTickets,
        ownerCode: shopOwners.ownerCode,
        ownerName: shopOwners.fullName,
        ownerEmail: shopOwners.email,
        ownerMobile: shopOwners.mobileNumber,
        shopName: shops.shopName,
      })
      .from(supportTickets)
      .leftJoin(shopOwners, eq(supportTickets.ownerId, shopOwners.id))
      .leftJoin(shops, and(eq(shops.ownerId, shopOwners.id), eq(shops.isPrimary, true), isNull(shops.deletedAt)))
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(supportTickets.lastReplyAt))
      .limit(200);

    return apiOk({
      items: rows.map((r) => ({
        ...r.ticket,
        ownerCode: r.ownerCode || (r.ticket.source === "pre_login" ? "PRE-LOGIN" : "GUEST"),
        ownerName: r.ownerName || r.ticket.contactName || "Guest User",
        ownerEmail:
          r.ownerEmail ||
          r.ownerMobile ||
          r.ticket.contactEmail ||
          r.ticket.contactPhone ||
          "—",
        shopName:
          r.shopName ||
          (r.ticket.source === "pre_login" ? "Pre-Login Issue" : "—"),
      })),
    });
  } catch (error) {
    return handleApiError(error);
  }
}
