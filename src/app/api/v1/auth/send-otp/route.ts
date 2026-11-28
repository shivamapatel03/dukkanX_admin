import { androidSendOtpSchema } from "@/server/validators/schemas";
import { apiOk, ApiError, handleApiError } from "@/server/auth/guards";
import { getClientIp } from "@/server/auth/rate-limit";
import { sendOwnerEmailOtp, sendOwnerOtp } from "@/server/services/owner-auth.service";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const input = androidSendOtpSchema.parse(body);
    const ipAddress = getClientIp(request);

    if (input.channel === "email" || (!input.mobileNumber && input.email)) {
      if (!input.email) {
        throw new ApiError(400, "EMAIL_REQUIRED", "Email address is required");
      }
      const result = await sendOwnerEmailOtp({
        email: input.email,
        purpose: "owner_email_auth",
        isResend: input.isResend,
        ipAddress,
      });
      return apiOk(result);
    }

    if (!input.mobileNumber) {
      throw new ApiError(400, "MOBILE_REQUIRED", "Mobile number is required");
    }

    const result = await sendOwnerOtp({
      countryCode: input.countryCode,
      mobileNumber: input.mobileNumber,
      isResend: input.isResend,
      ipAddress,
    });

    return apiOk(result);
  } catch (error) {
    return handleApiError(error);
  }
}
