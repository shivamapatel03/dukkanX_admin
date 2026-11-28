import { eq } from "drizzle-orm";
import { getDb } from "@/server/db";
import { supportTickets, supportReplies, notificationCampaigns, shopOwners } from "@/server/db/schema";
import { apiOk, ApiError, handleApiError, requireAdmin } from "@/server/auth/guards";
import { adminSupportReplySchema } from "@/server/validators/schemas";
import { recordAdminAuditLog } from "@/server/services/audit";
import { dispatchNotificationCampaign } from "@/server/services/notification.service";
import { sendSupportEmailNotification } from "@/server/services/owner-email.service";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdmin(request, "support.write");
    const { id } = await context.params;
    const body = await request.json();
    const input = adminSupportReplySchema.parse(body);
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

    const [reply] = await db
      .insert(supportReplies)
      .values({
        ticketId: id,
        senderType: "admin",
        senderAdminId: admin.id,
        message: input.message.trim(),
        isInternalNote: input.isInternalNote,
      })
      .returning();

    const nextStatus = input.status ?? (ticket.status === "open" ? "in_progress" : ticket.status);
    await db
      .update(supportTickets)
      .set({
        status: nextStatus,
        assignedAdminId: admin.id,
        lastReplyAt: now,
        resolvedAt: nextStatus === "resolved" ? now : ticket.resolvedAt,
        updatedAt: now,
      })
      .where(eq(supportTickets.id, id));

    if (!input.isInternalNote) {
      const [campaign] = await db
        .insert(notificationCampaigns)
        .values({
          title: `Support Reply: ${ticket.ticketNumber}`,
          message: input.message.trim().slice(0, 180),
          category: "important_account_notice",
          targetScreen: "support",
          audienceType: "individual",
          targetOwnerIds: [ticket.ownerId],
          status: "draft",
          createdByAdminId: admin.id,
        })
        .returning();

      await dispatchNotificationCampaign(campaign.id);

      const [owner] = await db
        .select({ email: shopOwners.email, fullName: shopOwners.fullName })
        .from(shopOwners)
        .where(eq(shopOwners.id, ticket.ownerId))
        .limit(1);

      if (owner?.email) {
        void sendSupportEmailNotification({
          to: owner.email,
          ownerName: owner.fullName || "Shop Owner",
          ownerId: ticket.ownerId,
          ticketNumber: ticket.ticketNumber,
          subject: ticket.subject,
          message: input.message.trim(),
          isReply: true,
        });
      }
    }

    await recordAdminAuditLog({
      adminUserId: admin.id,
      actorEmail: admin.email,
      actionType: input.isInternalNote ? "support_internal_note" : "support_ticket_replied",
      targetType: "support_ticket",
      targetId: id,
      targetOwnerId: ticket.ownerId,
      summary: `${input.isInternalNote ? "Added internal note to" : "Replied to"} ticket ${ticket.ticketNumber}`,
      request,
    });

    return apiOk({ reply }, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
