import { androidVerifyOtpSchema } from "@/server/validators/schemas";
import { apiOk, handleApiError } from "@/server/auth/guards";
import { getClientIp } from "@/server/auth/rate-limit";
import { verifyOwnerMobileOtpAndCreateSession } from "@/server/services/owner-auth.service";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const input = androidVerifyOtpSchema.parse(body);
    const ipAddress = getClientIp(request);

    const session = await verifyOwnerMobileOtpAndCreateSession({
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
