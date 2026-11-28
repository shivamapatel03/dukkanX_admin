import { androidCreateOrderSchema } from "@/server/validators/schemas";
import { apiOk, handleApiError, requireOwner } from "@/server/auth/guards";
import { createAndroidPaymentOrder } from "@/server/services/subscription.service";

export async function POST(request: Request) {
  try {
    const owner = await requireOwner(request);
    const body = await request.json();
    const input = androidCreateOrderSchema.parse(body);

    const order = await createAndroidPaymentOrder({
      ownerId: owner.id,
      planId: input.planId,
      planCode: input.planCode,
      couponCode: input.couponCode,
      idempotencyKey: input.idempotencyKey,
    });

    return apiOk(order, order.idempotentReplay ? 200 : 201);
  } catch (error) {
    return handleApiError(error);
  }
}
