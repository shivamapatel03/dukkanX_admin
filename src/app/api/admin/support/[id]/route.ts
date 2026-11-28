import { eq, asc, and, isNull } from "drizzle-orm";
import { getDb } from "@/server/db";
import { supportTickets, supportReplies, shopOwners, shops, adminUsers } from "@/server/db/schema";
import { apiOk, ApiError, handleApiError, requireAdmin } from "@/server/auth/guards";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdmin(request, "support.read");
    const { id } = await context.params;
    const db = getDb();

    const [row] = await db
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
      .where(eq(supportTickets.id, id))
      .limit(1);

    if (!row) {
      throw new ApiError(404, "TICKET_NOT_FOUND", "Support ticket not found");
    }

    const replies = await db
      .select({
        id: supportReplies.id,
        senderType: supportReplies.senderType,
        message: supportReplies.message,
        isInternalNote: supportReplies.isInternalNote,
        createdAt: supportReplies.createdAt,
        adminName: adminUsers.fullName,
      })
      .from(supportReplies)
      .leftJoin(adminUsers, eq(supportReplies.senderAdminId, adminUsers.id))
      .where(eq(supportReplies.ticketId, id))
      .orderBy(asc(supportReplies.createdAt));

    return apiOk({
      ticket: {
        ...row.ticket,
        ownerCode: row.ownerCode,
        ownerName: row.ownerName,
        ownerMobile: row.ownerMobile,
        shopName: row.shopName || "—",
      },
      replies,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
