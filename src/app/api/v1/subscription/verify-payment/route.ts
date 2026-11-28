import { androidVerifyPaymentSchema } from "@/server/validators/schemas";
import { apiOk, handleApiError, requireOwner } from "@/server/auth/guards";
import { verifyAndroidRazorpayPayment } from "@/server/services/subscription.service";

export async function POST(request: Request) {
  try {
    const owner = await requireOwner(request);
    const body = await request.json();
    const input = androidVerifyPaymentSchema.parse(body);

    const result = await verifyAndroidRazorpayPayment({
      ownerId: owner.id,
      razorpayOrderId: input.razorpayOrderId,
      razorpayPaymentId: input.razorpayPaymentId,
      razorpaySignature: input.razorpaySignature,
    });

    return apiOk(result);
  } catch (error) {
    return handleApiError(error);
  }
}
