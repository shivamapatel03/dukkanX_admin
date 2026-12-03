import { androidSendEmailOtpSchema } from "@/server/validators/schemas";
import { apiOk, handleApiError } from "@/server/auth/guards";
import { getClientIp } from "@/server/auth/rate-limit";
import { sendOwnerEmailOtp } from "@/server/services/owner-auth.service";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const input = androidSendEmailOtpSchema.parse(body);
    const ipAddress = getClientIp(request);

    const result = await sendOwnerEmailOtp({
      email: input.email,
      purpose: input.purpose,
      isResend: input.isResend,
      ipAddress,
    });

    return apiOk(result);
  } catch (error) {
    return handleApiError(error);
  }
}
