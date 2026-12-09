import Razorpay from "razorpay";
import { verifyHmacSha256Signature } from "@/server/auth/crypto";

let razorpayClient: Razorpay | null = null;
let razorpayClientCacheKey = "";

export function sanitizeRazorpayCredential(raw: string | undefined | null): string {
  if (!raw) return "";
  let cleaned = raw.trim();
  if (
    (cleaned.startsWith('"') && cleaned.endsWith('"') && cleaned.length >= 2) ||
    (cleaned.startsWith("'") && cleaned.endsWith("'") && cleaned.length >= 2)
  ) {
    cleaned = cleaned.slice(1, -1);
  }
  return cleaned.trim().replace(/(?:\\r|\\n|[\r\n])+$/g, "").trim();
}

export function getRazorpayConfigStatus() {
  const keyId = sanitizeRazorpayCredential(process.env.RAZORPAY_KEY_ID);
  const keySecret = sanitizeRazorpayCredential(process.env.RAZORPAY_KEY_SECRET);
  const webhookSecret = sanitizeRazorpayCredential(process.env.RAZORPAY_WEBHOOK_SECRET);

  return {
    configured: Boolean(keyId && keySecret),
    webhookConfigured: Boolean(webhookSecret),
    keyIdPrefix: keyId ? `${keyId.slice(0, 12)}...` : null,
    mode: keyId.startsWith("rzp_live_") ? "live" : keyId.startsWith("rzp_test_") ? "test" : "unconfigured",
  };
}

export function getRazorpayPublicKeyId(): string | null {
  return sanitizeRazorpayCredential(process.env.RAZORPAY_KEY_ID) || null;
}

function getClient(): Razorpay | null {
  const keyId = sanitizeRazorpayCredential(process.env.RAZORPAY_KEY_ID);
  const keySecret = sanitizeRazorpayCredential(process.env.RAZORPAY_KEY_SECRET);
  if (!keyId || !keySecret) return null;

  const cacheKey = `${keyId}:${keySecret.length}:${keySecret.slice(0, 4)}`;
  if (!razorpayClient || razorpayClientCacheKey !== cacheKey) {
    razorpayClient = new Razorpay({
      key_id: keyId,
      key_secret: keySecret,
    });
    razorpayClientCacheKey = cacheKey;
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
  const keySecret = sanitizeRazorpayCredential(process.env.RAZORPAY_KEY_SECRET);
  if (!keySecret) {
    return false;
  }
  const payload = `${params.razorpayOrderId.trim()}|${params.razorpayPaymentId.trim()}`;
  return verifyHmacSha256Signature(payload, params.razorpaySignature, keySecret);
}

export interface GatewayVerifiedPayment {
  paymentId: string;
  orderId: string;
  amountInPaise: number;
  currency: string;
  status: "captured";
  method: string;
}

export type GatewayPaymentVerificationResult =
  | { verified: true; payment: GatewayVerifiedPayment }
  | { verified: false; reason: string; unavailable?: boolean };

export async function verifyRazorpayPaymentWithGatewayApi(params: {
  razorpayOrderId: string;
  razorpayPaymentId?: string | null;
  expectedAmountInPaise: number;
  expectedCurrency: string;
}): Promise<GatewayPaymentVerificationResult> {
  const client = getClient();
  if (!client) {
    return {
      verified: false,
      unavailable: true,
      reason: "Razorpay server credentials are not configured",
    };
  }

  const targetOrderId = params.razorpayOrderId.trim();
  const requestedPaymentId = params.razorpayPaymentId?.trim() || "";
  const expectedCurrency = params.expectedCurrency.trim().toUpperCase();

  try {
    type RawPayment = {
      id: string;
      order_id?: string | null;
      amount: number | string;
      currency?: string;
      status?: string;
      captured?: boolean;
      method?: string;
      error_description?: string | null;
    };

    const candidates: RawPayment[] = [];
    if (requestedPaymentId.startsWith("pay_")) {
      try {
        const fetched = (await client.payments.fetch(requestedPaymentId)) as unknown as RawPayment;
        if (fetched && fetched.id) {
          candidates.push(fetched);
        }
      } catch {
        // Fall through to orders.fetchPayments
      }
    }

    const orderPayments = (await client.orders.fetchPayments(targetOrderId)) as unknown as {
      items?: RawPayment[];
    };
    if (Array.isArray(orderPayments?.items)) {
      for (const item of orderPayments.items) {
        if (item && item.id && !candidates.some((c) => c.id === item.id)) {
          candidates.push(item);
        }
      }
    }

    if (candidates.length === 0) {
      return {
        verified: false,
        reason: `No Razorpay payments found for order ${targetOrderId}`,
      };
    }

    for (const candidate of candidates) {
      if (candidate.order_id && candidate.order_id !== targetOrderId) {
        continue;
      }
      if (Number(candidate.amount) !== params.expectedAmountInPaise) {
        continue;
      }
      if (String(candidate.currency || "").toUpperCase() !== expectedCurrency) {
        continue;
      }

      let currentStatus = String(candidate.status || "").toLowerCase();
      let isCaptured = Boolean(candidate.captured) || currentStatus === "captured";
      let paymentMethod = String(candidate.method || "razorpay");

      if (!isCaptured && currentStatus === "authorized") {
        try {
          const captured = (await client.payments.capture(
            candidate.id,
            params.expectedAmountInPaise,
            expectedCurrency
          )) as unknown as RawPayment;
          currentStatus = String(captured.status || "").toLowerCase();
          isCaptured = Boolean(captured.captured) || currentStatus === "captured";
          if (captured.method) {
            paymentMethod = String(captured.method);
          }
        } catch {
          // Re-fetch to check whether Razorpay auto-capture settled concurrently
          const refreshed = (await client.payments.fetch(candidate.id)) as unknown as RawPayment;
          currentStatus = String(refreshed.status || "").toLowerCase();
          isCaptured = Boolean(refreshed.captured) || currentStatus === "captured";
          if (refreshed.method) {
            paymentMethod = String(refreshed.method);
          }
        }
      }

      if (isCaptured) {
        return {
          verified: true,
          payment: {
            paymentId: candidate.id,
            orderId: targetOrderId,
            amountInPaise: Number(candidate.amount),
            currency: expectedCurrency,
            status: "captured",
            method: paymentMethod,
          },
        };
      }
    }

    const first = candidates[0];
    return {
      verified: false,
      reason: first?.error_description
        ? `Gateway payment status '${first.status}': ${first.error_description}`
        : `Payment on Razorpay is '${first?.status ?? "unknown"}' and does not match captured ${expectedCurrency} ${params.expectedAmountInPaise}`,
    };
  } catch (err) {
    return {
      verified: false,
      unavailable: true,
      reason: err instanceof Error ? err.message : "Failed to verify payment with Razorpay API",
    };
  }
}

export function verifyRazorpayWebhookSignature(
  rawBody: string,
  headerSignature: string | null
): boolean {
  const webhookSecret = sanitizeRazorpayCredential(process.env.RAZORPAY_WEBHOOK_SECRET);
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
