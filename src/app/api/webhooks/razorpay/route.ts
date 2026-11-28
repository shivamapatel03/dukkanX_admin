import { apiOk, handleApiError } from "@/server/auth/guards";
import { processRazorpayWebhook } from "@/server/services/subscription.service";

export async function POST(request: Request) {
  try {
    const rawBody = await request.text();
    const signatureHeader = request.headers.get("x-razorpay-signature");
    const eventIdHeader = request.headers.get("x-razorpay-event-id");

    const result = await processRazorpayWebhook({
      rawBody,
      signatureHeader,
      eventIdHeader,
    });

    return apiOk(result);
  } catch (error) {
    return handleApiError(error);
  }
}
