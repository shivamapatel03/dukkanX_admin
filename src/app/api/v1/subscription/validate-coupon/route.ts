import { androidValidateCouponSchema } from "@/server/validators/schemas";
import { ApiError, apiOk, handleApiError, requireOwner } from "@/server/auth/guards";
import { checkRateLimit } from "@/server/auth/rate-limit";
import { validateAndroidCoupon } from "@/server/services/subscription.service";

export async function POST(request: Request) {
  try {
    const owner = await requireOwner(request);
    const rate = checkRateLimit(`owner-coupon:${owner.id}`, 30, 60_000);
    if (!rate.allowed) {
      throw new ApiError(
        429,
        "RATE_LIMITED",
        "Too many coupon checks. Please wait a minute before trying again."
      );
    }

    const body = await request.json();
    const input = androidValidateCouponSchema.parse(body);

    const result = await validateAndroidCoupon({
      planId: input.planId,
      planCode: input.planCode,
      couponCode: input.couponCode,
    });

    return apiOk(result);
  } catch (error) {
    return handleApiError(error);
  }
}
