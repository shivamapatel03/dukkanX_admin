import { androidSendOtpSchema } from "@/server/validators/schemas";
import { apiOk, ApiError, handleApiError } from "@/server/auth/guards";
import { getClientIp } from "@/server/auth/rate-limit";
import { sendOwnerEmailOtp } from "@/server/services/owner-auth.service";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as Record<string, unknown>;
    if (body && typeof body === "object" && "mobileNumber" in body && !("email" in body && body.email)) {
      throw new ApiError(
        400,
        "MOBILE_OTP_REMOVED",
        "Phone number login has been removed. Please sign in using your email address."
      );
    }

    const input = androidSendOtpSchema.parse(body);
    const ipAddress = getClientIp(request);

    const result = await sendOwnerEmailOtp({
      email: input.email,
      purpose: "owner_email_auth",
      isResend: input.isResend,
      ipAddress,
    });

    return apiOk(result);
  } catch (error) {
    return handleApiError(error);
  }
}
