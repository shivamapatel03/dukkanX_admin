import { androidVerifyOtpSchema } from "@/server/validators/schemas";
import { apiOk, ApiError, handleApiError } from "@/server/auth/guards";
import { getClientIp } from "@/server/auth/rate-limit";
import { verifyOwnerEmailOtpAndCreateSession } from "@/server/services/owner-auth.service";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as Record<string, unknown>;
    if (body && typeof body === "object" && "mobileNumber" in body && !("email" in body && body.email)) {
      throw new ApiError(
        400,
        "MOBILE_OTP_REMOVED",
        "Phone number login has been removed. Please verify using your email address."
      );
    }

    const input = androidVerifyOtpSchema.parse(body);
    const ipAddress = getClientIp(request);

    const session = await verifyOwnerEmailOtpAndCreateSession({
      email: input.email,
      otp: input.otp,
      ownerName: input.ownerName,
      device: input.device,
      ipAddress,
    });

    return apiOk(session);
  } catch (error) {
    return handleApiError(error);
  }
}
