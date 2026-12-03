import { z } from "zod";
import { apiOk, handleApiError, requireOwner } from "@/server/auth/guards";
import { getClientIp } from "@/server/auth/rate-limit";
import { sendOwnerEmailOtp } from "@/server/services/owner-auth.service";

const ownerEmailSendSchema = z.object({
  email: z.string().trim().email("Valid email address required").max(255),
  isResend: z.boolean().optional().default(false),
});

export async function POST(request: Request) {
  try {
    const owner = await requireOwner(request);
    const body = await request.json();
    const input = ownerEmailSendSchema.parse(body);
    const ipAddress = getClientIp(request);

    const result = await sendOwnerEmailOtp({
      email: input.email,
      purpose: "owner_email_verify",
      isResend: input.isResend,
      ipAddress,
      ownerId: owner.id,
    });

    return apiOk(result);
  } catch (error) {
    return handleApiError(error);
  }
}
