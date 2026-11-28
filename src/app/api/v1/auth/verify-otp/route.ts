import { androidVerifyOtpSchema } from "@/server/validators/schemas";
import { apiOk, ApiError, handleApiError } from "@/server/auth/guards";
import { getClientIp } from "@/server/auth/rate-limit";
import {
  verifyOwnerEmailOtpAndCreateSession,
  verifyOwnerOtpAndCreateSession,
} from "@/server/services/owner-auth.service";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const input = androidVerifyOtpSchema.parse(body);
    const ipAddress = getClientIp(request);

    if (input.channel === "email" || (!input.mobileNumber && input.email)) {
      if (!input.email) {
        throw new ApiError(400, "EMAIL_REQUIRED", "Email address is required");
      }
      const session = await verifyOwnerEmailOtpAndCreateSession({
        email: input.email,
        otp: input.otp,
        ownerName: input.ownerName,
        device: input.device,
        ipAddress,
      });
      return apiOk(session);
    }

    if (!input.mobileNumber) {
      throw new ApiError(400, "MOBILE_REQUIRED", "Mobile number is required");
    }

    const session = await verifyOwnerOtpAndCreateSession({
      countryCode: input.countryCode,
      mobileNumber: input.mobileNumber,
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
