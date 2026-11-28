import { eq } from "drizzle-orm";
import { getDb } from "@/server/db";
import { supportTickets } from "@/server/db/schema";
import { apiOk, ApiError, handleApiError, requireAdmin } from "@/server/auth/guards";
import { adminSupportStatusSchema } from "@/server/validators/schemas";
import { recordAdminAuditLog } from "@/server/services/audit";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdmin(request, "support.write");
    const { id } = await context.params;
    const body = await request.json();
    const input = adminSupportStatusSchema.parse(body);
    const db = getDb();
    const now = new Date();

    const [ticket] = await db
      .select()
      .from(supportTickets)
      .where(eq(supportTickets.id, id))
      .limit(1);

    if (!ticket) {
      throw new ApiError(404, "TICKET_NOT_FOUND", "Support ticket not found");
    }

    const [updated] = await db
      .update(supportTickets)
      .set({
        ...(input.status ? { status: input.status } : {}),
        ...(input.priority ? { priority: input.priority } : {}),
        ...(input.status === "resolved" ? { resolvedAt: now } : {}),
        updatedAt: now,
      })
      .where(eq(supportTickets.id, id))
      .returning();

    await recordAdminAuditLog({
      adminUserId: admin.id,
      actorEmail: admin.email,
      actionType: "support_ticket_updated",
      targetType: "support_ticket",
      targetId: id,
      targetOwnerId: ticket.ownerId,
      summary: `Updated ticket ${ticket.ticketNumber} (status: ${updated.status}, priority: ${updated.priority})`,
      details: input,
      request,
    });

    return apiOk({ ticket: updated });
  } catch (error) {
    return handleApiError(error);
  }
}
