import crypto from "crypto";
import { getDb } from "@/server/db";
import { supportTickets } from "@/server/db/schema";
import { ApiError, apiOk, handleApiError } from "@/server/auth/guards";
import { checkRateLimit, getClientIp } from "@/server/auth/rate-limit";
import { androidPublicSupportCreateSchema } from "@/server/validators/schemas";

export async function POST(request: Request) {
  try {
    const ipAddress = getClientIp(request);
    const rateLimit = checkRateLimit(`public_support:${ipAddress}`, 5, 15 * 60 * 1000);
    if (!rateLimit.allowed) {
      throw new ApiError(
        429,
        "RATE_LIMITED",
        `Too many support requests submitted. Please wait ${rateLimit.retryAfterSeconds} seconds.`
      );
    }

    const body = await request.json();
    const input = androidPublicSupportCreateSchema.parse(body);
    const db = getDb();
    const now = new Date();

    const deviceInfoParts = [
      input.deviceModel,
      input.appVersion ? `v${input.appVersion}` : null,
    ].filter(Boolean);
    const deviceInfo =
      deviceInfoParts.length > 0 ? deviceInfoParts.join(" · ").slice(0, 200) : null;

    const ticketNumber = `TKT-${crypto.randomInt(100000, 999999)}`;
    const [ticket] = await db
      .insert(supportTickets)
      .values({
        ticketNumber,
        ownerId: null,
        source: "pre_login",
        contactName: input.contactName || "Guest User",
        contactPhone: input.contactPhone || null,
        contactEmail: input.contactEmail || null,
        deviceInfo,
        subject: input.subject.trim(),
        message: input.message.trim(),
        category: input.category,
        priority: input.priority,
        status: "open",
        lastReplyAt: now,
      })
      .returning({
        id: supportTickets.id,
        ticketNumber: supportTickets.ticketNumber,
        subject: supportTickets.subject,
        category: supportTickets.category,
        priority: supportTickets.priority,
        status: supportTickets.status,
        createdAt: supportTickets.createdAt,
      });

    return apiOk(
      {
        ticket,
        message: `Support ticket ${ticket.ticketNumber} created. Our team will reach out shortly.`,
      },
      201
    );
  } catch (error) {
    return handleApiError(error);
  }
}
