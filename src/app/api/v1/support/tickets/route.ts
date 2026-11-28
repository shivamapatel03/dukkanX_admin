import crypto from "crypto";
import { eq, desc } from "drizzle-orm";
import { getDb } from "@/server/db";
import { supportTickets } from "@/server/db/schema";
import { apiOk, handleApiError, requireOwner } from "@/server/auth/guards";
import { androidSupportCreateSchema } from "@/server/validators/schemas";
import { recordOwnerActivityEvent } from "@/server/services/audit";
import { sendSupportEmailNotification } from "@/server/services/owner-email.service";

export async function GET(request: Request) {
  try {
    const owner = await requireOwner(request, { allowSuspended: true });
    const db = getDb();

    const tickets = await db
      .select()
      .from(supportTickets)
      .where(eq(supportTickets.ownerId, owner.id))
      .orderBy(desc(supportTickets.lastReplyAt));

    return apiOk({ tickets });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const owner = await requireOwner(request, { allowSuspended: true });
    const body = await request.json();
    const input = androidSupportCreateSchema.parse(body);
    const db = getDb();
    const now = new Date();

    const ticketNumber = `TKT-${crypto.randomInt(100000, 999999)}`;
    const [ticket] = await db
      .insert(supportTickets)
      .values({
        ticketNumber,
        ownerId: owner.id,
        subject: input.subject.trim(),
        message: input.message.trim(),
        category: input.category,
        priority: input.priority,
        status: "open",
        lastReplyAt: now,
      })
      .returning();

    await recordOwnerActivityEvent({
      ownerId: owner.id,
      eventType: "ticket_created",
      description: `Submitted support ticket ${ticket.ticketNumber}: ${ticket.subject}`,
      metadata: { ticketId: ticket.id },
    });

    if (owner.email) {
      void sendSupportEmailNotification({
        to: owner.email,
        ownerName: owner.fullName || "Shop Owner",
        ownerId: owner.id,
        ticketNumber: ticket.ticketNumber,
        subject: ticket.subject,
        message: ticket.message,
        isReply: false,
      });
    }

    return apiOk({ ticket }, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
