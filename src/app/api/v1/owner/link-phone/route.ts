import { androidLinkPhoneSchema } from "@/server/validators/schemas";
import { apiOk, handleApiError, requireOwner } from "@/server/auth/guards";
import { getClientIp } from "@/server/auth/rate-limit";
import { linkOwnerMobileWithOtp } from "@/server/services/owner-auth.service";

export async function POST(request: Request) {
  try {
    const owner = await requireOwner(request);
    const body = await request.json();
    const input = androidLinkPhoneSchema.parse(body);
    const ipAddress = getClientIp(request);

    const result = await linkOwnerMobileWithOtp({
      ownerId: owner.id,
      countryCode: input.countryCode,
      mobileNumber: input.mobileNumber,
      otp: input.otp,
      ipAddress,
    });

    return apiOk(result);
  } catch (error) {
    return handleApiError(error);
  }
}
