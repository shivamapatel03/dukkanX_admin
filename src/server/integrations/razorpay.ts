import Razorpay from "razorpay";
import { verifyHmacSha256Signature } from "@/server/auth/crypto";

let razorpayClient: Razorpay | null = null;

export function getRazorpayConfigStatus() {
  const keyId = process.env.RAZORPAY_KEY_ID?.trim() || "";
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim() || "";
  const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET?.trim() || "";

  return {
    configured: Boolean(keyId && keySecret),
    webhookConfigured: Boolean(webhookSecret),
    keyIdPrefix: keyId ? `${keyId.slice(0, 12)}...` : null,
    mode: keyId.startsWith("rzp_live_") ? "live" : keyId.startsWith("rzp_test_") ? "test" : "unconfigured",
  };
}

export function getRazorpayPublicKeyId(): string | null {
  return process.env.RAZORPAY_KEY_ID?.trim() || null;
}

function getClient(): Razorpay | null {
  const keyId = process.env.RAZORPAY_KEY_ID?.trim();
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
  if (!keyId || !keySecret) return null;

  if (!razorpayClient) {
    razorpayClient = new Razorpay({
      key_id: keyId,
      key_secret: keySecret,
    });
  }
  return razorpayClient;
}

export async function createRazorpayOrder(params: {
  amountInPaise: number;
  currency: string;
  receipt: string;
  notes?: Record<string, string>;
}): Promise<{
  id: string;
  amount: number;
  currency: string;
  status: string;
  isSimulated: boolean;
}> {
  const client = getClient();
  if (!client) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("Razorpay credentials are not configured in production.");
    }
    return {
      id: `order_dev_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      amount: params.amountInPaise,
      currency: params.currency,
      status: "created",
      isSimulated: true,
    };
  }

  const order = await client.orders.create({
    amount: params.amountInPaise,
    currency: params.currency,
    receipt: params.receipt,
    notes: params.notes,
  });

  return {
    id: order.id,
    amount: Number(order.amount),
    currency: order.currency,
    status: order.status,
    isSimulated: false,
  };
}

export function verifyRazorpayPaymentSignature(params: {
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
}): boolean {
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
  if (!keySecret) {
    return false;
  }
  const payload = `${params.razorpayOrderId}|${params.razorpayPaymentId}`;
  return verifyHmacSha256Signature(payload, params.razorpaySignature, keySecret);
}

export function verifyRazorpayWebhookSignature(
  rawBody: string,
  headerSignature: string | null
): boolean {
  const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET?.trim();
  if (!webhookSecret || !headerSignature) {
    return false;
  }
  return verifyHmacSha256Signature(rawBody, headerSignature, webhookSecret);
}

export async function processRazorpayRefund(params: {
  razorpayPaymentId: string;
  amountInPaise: number;
  reason?: string;
}): Promise<{
  refundId: string;
  status: string;
  isSimulated: boolean;
}> {
  const client = getClient();
  if (!client) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("Razorpay credentials are not configured for refunds in production.");
    }
    return {
      refundId: `rfnd_dev_${Date.now()}`,
      status: "processed",
      isSimulated: true,
    };
  }

  const refund = await client.payments.refund(params.razorpayPaymentId, {
    amount: params.amountInPaise,
    notes: params.reason ? { reason: params.reason } : undefined,
  });

  return {
    refundId: refund.id,
    status: refund.status ?? "processed",
    isSimulated: false,
  };
}
