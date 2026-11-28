import { adminSendEmailOtpSchema } from "@/server/validators/schemas";
import { apiOk, handleApiError } from "@/server/auth/guards";
import { getClientIp } from "@/server/auth/rate-limit";
import { dispatchAdminEmailOtp } from "@/server/services/admin-email-otp.service";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const input = adminSendEmailOtpSchema.parse(body);
    const ipAddress = getClientIp(request);

    const result = await dispatchAdminEmailOtp({
      email: input.email,
      purpose: input.purpose,
      ipAddress,
      request,
    });

    return apiOk(result);
  } catch (error) {
    return handleApiError(error);
  }
}
