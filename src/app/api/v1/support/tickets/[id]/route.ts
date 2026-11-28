import { eq, and, asc } from "drizzle-orm";
import { getDb } from "@/server/db";
import { supportTickets, supportReplies } from "@/server/db/schema";
import { apiOk, ApiError, handleApiError, requireOwner } from "@/server/auth/guards";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const owner = await requireOwner(request, { allowSuspended: true });
    const { id } = await context.params;
    const db = getDb();

    const [ticket] = await db
      .select()
      .from(supportTickets)
      .where(and(eq(supportTickets.id, id), eq(supportTickets.ownerId, owner.id)))
      .limit(1);

    if (!ticket) {
      throw new ApiError(404, "TICKET_NOT_FOUND", "Support ticket not found");
    }

    // Never expose internal admin notes to shop owners
    const replies = await db
      .select({
        id: supportReplies.id,
        senderType: supportReplies.senderType,
        message: supportReplies.message,
        createdAt: supportReplies.createdAt,
      })
      .from(supportReplies)
      .where(and(eq(supportReplies.ticketId, ticket.id), eq(supportReplies.isInternalNote, false)))
      .orderBy(asc(supportReplies.createdAt));

    return apiOk({ ticket, replies });
  } catch (error) {
    return handleApiError(error);
  }
}
