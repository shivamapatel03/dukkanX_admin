import { androidSendOtpSchema } from "@/server/validators/schemas";
import { apiOk, handleApiError, requireOwner } from "@/server/auth/guards";
import { getClientIp } from "@/server/auth/rate-limit";
import { sendOwnerMobileOtp } from "@/server/services/owner-auth.service";

export async function POST(request: Request) {
  try {
    await requireOwner(request);
    const body = await request.json();
    const input = androidSendOtpSchema.parse(body);
    const ipAddress = getClientIp(request);

    const result = await sendOwnerMobileOtp({
      countryCode: input.countryCode,
      mobileNumber: input.mobileNumber,
      purpose: "owner_phone_link",
      isResend: input.isResend,
      ipAddress,
    });

    return apiOk(result);
  } catch (error) {
    return handleApiError(error);
  }
}
