import { androidSendOtpSchema } from "@/server/validators/schemas";
import { apiOk, handleApiError } from "@/server/auth/guards";
import { getClientIp } from "@/server/auth/rate-limit";
import { sendOwnerMobileOtp } from "@/server/services/owner-auth.service";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const input = androidSendOtpSchema.parse(body);
    const ipAddress = getClientIp(request);

    const result = await sendOwnerMobileOtp({
      countryCode: input.countryCode,
      mobileNumber: input.mobileNumber,
      purpose: "owner_auth",
      isResend: input.isResend,
      ipAddress,
    });

    return apiOk(result);
  } catch (error) {
    return handleApiError(error);
  }
}
