import { eq, and } from "drizzle-orm";
import { getDb } from "@/server/db";
import { supportTickets, supportReplies } from "@/server/db/schema";
import { apiOk, ApiError, handleApiError, requireOwner } from "@/server/auth/guards";
import { androidSupportReplySchema } from "@/server/validators/schemas";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const owner = await requireOwner(request, { allowSuspended: true });
    const { id } = await context.params;
    const body = await request.json();
    const input = androidSupportReplySchema.parse(body);
    const db = getDb();
    const now = new Date();

    const [ticket] = await db
      .select()
      .from(supportTickets)
      .where(and(eq(supportTickets.id, id), eq(supportTickets.ownerId, owner.id)))
      .limit(1);

    if (!ticket) {
      throw new ApiError(404, "TICKET_NOT_FOUND", "Support ticket not found");
    }

    const [reply] = await db
      .insert(supportReplies)
      .values({
        ticketId: ticket.id,
        senderType: "owner",
        senderOwnerId: owner.id,
        message: input.message.trim(),
        isInternalNote: false,
      })
      .returning();

    await db
      .update(supportTickets)
      .set({
        status: ticket.status === "closed" || ticket.status === "resolved" ? "open" : ticket.status,
        lastReplyAt: now,
        updatedAt: now,
      })
      .where(eq(supportTickets.id, ticket.id));

    return apiOk({ reply }, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
