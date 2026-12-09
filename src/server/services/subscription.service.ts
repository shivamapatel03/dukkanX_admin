import { eq, and, desc, inArray, lte, sql, isNull } from "drizzle-orm";
import { getDb } from "@/server/db";
import {
  subscriptionPlans,
  subscriptions,
  paymentTransactions,
  paymentWebhookEvents,
  coupons,
  couponRedemptions,
} from "@/server/db/schema";
import {
  createRazorpayOrder,
  getRazorpayPublicKeyId,
  verifyRazorpayPaymentSignature,
  verifyRazorpayPaymentWithGatewayApi,
  verifyRazorpayWebhookSignature,
} from "@/server/integrations/razorpay";
import { ApiError } from "@/server/auth/guards";
import { recordOwnerActivityEvent } from "./audit";

export type EffectiveSubStatus =
  | "free_trial"
  | "active"
  | "expiring_soon"
  | "expired"
  | "cancelled"
  | "payment_pending";

export function computeEffectiveStatus(
  rawStatus: EffectiveSubStatus,
  expiryDate: Date,
  now = new Date()
): EffectiveSubStatus {
  if (rawStatus === "cancelled" || rawStatus === "payment_pending" || rawStatus === "expired") {
    return rawStatus;
  }
  if (expiryDate.getTime() <= now.getTime()) {
    return "expired";
  }
  const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
  if (rawStatus === "active" && expiryDate.getTime() - now.getTime() <= sevenDaysMs) {
    return "expiring_soon";
  }
  return rawStatus;
}

export function computeDaysRemaining(expiryDate: Date, now = new Date()): number {
  const diff = expiryDate.getTime() - now.getTime();
  if (diff <= 0) return 0;
  return Math.ceil(diff / (24 * 60 * 60 * 1000));
}

export async function reconcileSubscriptions() {
  const db = getDb();
  const now = new Date();
  const sevenDaysAhead = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

  const expiredRows = await db
    .update(subscriptions)
    .set({ status: "expired", updatedAt: now })
    .where(
      and(
        inArray(subscriptions.status, ["active", "expiring_soon", "free_trial"]),
        lte(subscriptions.expiryDate, now)
      )
    )
    .returning({ id: subscriptions.id, ownerId: subscriptions.ownerId });

  const expiringSoonRows = await db
    .update(subscriptions)
    .set({ status: "expiring_soon", updatedAt: now })
    .where(
      and(
        eq(subscriptions.status, "active"),
        lte(subscriptions.expiryDate, sevenDaysAhead),
        sql`${subscriptions.expiryDate} > ${now}`
      )
    )
    .returning({ id: subscriptions.id, ownerId: subscriptions.ownerId });

  return {
    expiredCount: expiredRows.length,
    expiringSoonCount: expiringSoonRows.length,
    checkedAt: now.toISOString(),
  };
}

export async function getAuthoritativeOwnerSubscription(ownerId: string) {
  const db = getDb();
  const now = new Date();

  const [latestSub] = await db
    .select({
      subscription: subscriptions,
      plan: subscriptionPlans,
    })
    .from(subscriptions)
    .innerJoin(subscriptionPlans, eq(subscriptions.planId, subscriptionPlans.id))
    .where(eq(subscriptions.ownerId, ownerId))
    .orderBy(desc(subscriptions.createdAt))
    .limit(1);

  if (!latestSub) {
    return {
      hasSubscription: false,
      subscriptionId: null,
      status: "expired" as EffectiveSubStatus,
      plan: null,
      startDate: null,
      expiryDate: null,
      daysRemaining: 0,
      autoRenew: false,
      premiumAccessAllowed: false,
      localPosAllowed: true, // Offline-first rule: local POS/data is NEVER deleted or blocked
      renewalRequired: true,
      bannerMessage: "No active subscription found. Buy Monthly Plan to unlock all DukaanX features. Your local shop data stays safe.",
      verifiedAt: now.toISOString(),
    };
  }

  const effectiveStatus = computeEffectiveStatus(
    latestSub.subscription.status,
    latestSub.subscription.expiryDate,
    now
  );

  // Persist transition if expired on read
  if (effectiveStatus !== latestSub.subscription.status) {
    await db
      .update(subscriptions)
      .set({
        status: effectiveStatus,
        lastVerifiedAt: now,
        updatedAt: now,
      })
      .where(eq(subscriptions.id, latestSub.subscription.id));
  } else {
    await db
      .update(subscriptions)
      .set({ lastVerifiedAt: now })
      .where(eq(subscriptions.id, latestSub.subscription.id));
  }

  const remaining = computeDaysRemaining(latestSub.subscription.expiryDate, now);
  const premiumAllowed =
    effectiveStatus === "active" ||
    effectiveStatus === "expiring_soon" ||
    effectiveStatus === "free_trial";

  let bannerMessage: string | null = null;
  if (effectiveStatus === "expired") {
    bannerMessage =
      latestSub.subscription.amountInPaise === 0
        ? "Your free trial has ended. Buy Monthly Plan to unlock all features. All local products, bills, and customers remain safe."
        : "Your DukaanX subscription has expired. Buy Monthly Plan to unlock all features. All local products, bills, and customers remain safe.";
  } else if (effectiveStatus === "expiring_soon") {
    bannerMessage = `Your ${latestSub.plan.name} expires in ${remaining} day${remaining === 1 ? "" : "s"}. Buy Monthly Plan or renew early to avoid interruption.`;
  } else if (effectiveStatus === "free_trial" && remaining <= 3) {
    bannerMessage = `Your free trial ends in ${remaining} day${remaining === 1 ? "" : "s"}. Buy Monthly Plan to continue uninterrupted access.`;
  } else if (effectiveStatus === "payment_pending") {
    bannerMessage = "Payment confirmation is pending verification.";
  } else if (effectiveStatus === "cancelled") {
    bannerMessage = "Your subscription was cancelled. Buy Monthly Plan to reactivate access.";
  }

  return {
    hasSubscription: true,
    subscriptionId: latestSub.subscription.id,
    status: effectiveStatus,
    plan: {
      id: latestSub.plan.id,
      code: latestSub.plan.code,
      name: latestSub.plan.name,
      billingCycle: latestSub.plan.billingCycle,
      priceInPaise: latestSub.plan.priceInPaise,
      currency: latestSub.plan.currency,
      durationDays: latestSub.plan.durationDays,
    },
    startDate: latestSub.subscription.startDate.toISOString(),
    expiryDate: latestSub.subscription.expiryDate.toISOString(),
    daysRemaining: remaining,
    autoRenew: latestSub.subscription.autoRenew,
    premiumAccessAllowed: premiumAllowed,
    localPosAllowed: true,
    renewalRequired: !premiumAllowed,
    bannerMessage,
    verifiedAt: now.toISOString(),
  };
}

export function computeCouponDiscountAmounts(params: {
  baseAmountInPaise: number;
  discountType: "percentage" | "fixed";
  discountValue: number;
  maxDiscountInPaise?: number | null;
}) {
  let discountInPaise =
    params.discountType === "percentage"
      ? Math.floor((params.baseAmountInPaise * params.discountValue) / 100)
      : params.discountValue;

  if (
    params.maxDiscountInPaise !== null &&
    params.maxDiscountInPaise !== undefined &&
    discountInPaise > params.maxDiscountInPaise
  ) {
    discountInPaise = params.maxDiscountInPaise;
  }
  discountInPaise = Math.max(0, Math.min(discountInPaise, params.baseAmountInPaise));

  return {
    discountInPaise,
    finalAmountInPaise: Math.max(0, params.baseAmountInPaise - discountInPaise),
  };
}

export async function resolveActiveSubscriptionPlan(params: {
  planId?: string | null;
  planCode?: string | null;
}) {
  const db = getDb();
  const cleanPlanId = params.planId?.trim();
  const cleanPlanCode = params.planCode?.trim().toLowerCase();

  const [plan] = await db
    .select()
    .from(subscriptionPlans)
    .where(
      cleanPlanId
        ? and(eq(subscriptionPlans.id, cleanPlanId), eq(subscriptionPlans.isActive, true))
        : cleanPlanCode
          ? and(eq(subscriptionPlans.code, cleanPlanCode), eq(subscriptionPlans.isActive, true))
          : eq(subscriptionPlans.isActive, true)
    )
    .orderBy(subscriptionPlans.sortOrder)
    .limit(1);

  if (!plan) {
    throw new ApiError(404, "PLAN_NOT_FOUND", "Selected subscription plan was not found or is inactive");
  }

  return plan;
}

export async function calculateDiscountWithCoupon(params: {
  planCode: string;
  baseAmountInPaise: number;
  couponCode?: string | null;
}) {
  const normalizedCode = params.couponCode?.toUpperCase().trim() || "";
  if (!normalizedCode) {
    return { coupon: null, discountInPaise: 0, finalAmountInPaise: params.baseAmountInPaise };
  }

  const db = getDb();
  const now = new Date();

  const [coupon] = await db
    .select()
    .from(coupons)
    .where(and(eq(coupons.code, normalizedCode), isNull(coupons.deletedAt)))
    .limit(1);

  if (!coupon || !coupon.isActive) {
    throw new ApiError(400, "INVALID_COUPON", "Coupon code is invalid or inactive");
  }
  if (now < coupon.startDate || now > coupon.expiryDate) {
    throw new ApiError(400, "COUPON_EXPIRED", "Coupon code is outside its validity period");
  }
  if (coupon.usageLimit !== null && coupon.usedCount >= coupon.usageLimit) {
    throw new ApiError(400, "COUPON_LIMIT_REACHED", "Coupon redemption limit has been reached");
  }
  if (
    coupon.eligiblePlanCodes.length > 0 &&
    !coupon.eligiblePlanCodes.includes(params.planCode)
  ) {
    throw new ApiError(400, "COUPON_NOT_ELIGIBLE", "Coupon is not valid for the selected plan");
  }

  const { discountInPaise, finalAmountInPaise } = computeCouponDiscountAmounts({
    baseAmountInPaise: params.baseAmountInPaise,
    discountType: coupon.discountType,
    discountValue: coupon.discountValue,
    maxDiscountInPaise: coupon.maxDiscountInPaise,
  });

  return {
    coupon,
    discountInPaise,
    finalAmountInPaise,
  };
}

export async function validateAndroidCoupon(params: {
  planId?: string | null;
  planCode?: string | null;
  couponCode: string;
}) {
  const plan = await resolveActiveSubscriptionPlan({
    planId: params.planId,
    planCode: params.planCode,
  });

  const { coupon, discountInPaise, finalAmountInPaise } = await calculateDiscountWithCoupon({
    planCode: plan.code,
    baseAmountInPaise: plan.priceInPaise,
    couponCode: params.couponCode,
  });

  if (!coupon) {
    throw new ApiError(400, "INVALID_COUPON", "Coupon code is invalid or inactive");
  }

  if (finalAmountInPaise <= 0) {
    throw new ApiError(
      400,
      "ZERO_AMOUNT_ORDER",
      "Discount reduces payable amount to zero; contact support for complimentary activation."
    );
  }

  return {
    valid: true,
    coupon: {
      id: coupon.id,
      code: coupon.code,
      title: coupon.title,
      description: coupon.description,
      campaignType: coupon.campaignType,
      discountType: coupon.discountType,
      discountValue: coupon.discountValue,
      maxDiscountInPaise: coupon.maxDiscountInPaise,
      eligiblePlanCodes: coupon.eligiblePlanCodes,
      expiryDate: coupon.expiryDate.toISOString(),
    },
    plan: {
      id: plan.id,
      code: plan.code,
      name: plan.name,
      billingCycle: plan.billingCycle,
      durationDays: plan.durationDays,
      priceInPaise: plan.priceInPaise,
      currency: plan.currency,
    },
    originalAmountInPaise: plan.priceInPaise,
    discountInPaise,
    finalAmountInPaise,
    currency: plan.currency,
  };
}

export async function createAndroidPaymentOrder(params: {
  ownerId: string;
  planId?: string;
  planCode?: string;
  couponCode?: string;
  idempotencyKey: string;
}) {
  const db = getDb();

  // Check idempotency first to prevent duplicate Razorpay orders
  const [existingTxn] = await db
    .select()
    .from(paymentTransactions)
    .where(eq(paymentTransactions.idempotencyKey, params.idempotencyKey))
    .limit(1);

  if (existingTxn) {
    if (existingTxn.ownerId !== params.ownerId) {
      throw new ApiError(403, "FORBIDDEN", "Idempotency key belongs to another owner");
    }
    const [existingPlan] = await db
      .select()
      .from(subscriptionPlans)
      .where(eq(subscriptionPlans.id, existingTxn.planId))
      .limit(1);

    return {
      transactionId: existingTxn.id,
      transactionRef: existingTxn.transactionRef,
      razorpayOrderId: existingTxn.razorpayOrderId,
      razorpayKeyId: getRazorpayPublicKeyId(),
      amountInPaise: existingTxn.amountInPaise,
      discountInPaise: existingTxn.discountInPaise,
      currency: existingTxn.currency,
      status: existingTxn.status,
      plan: existingPlan ?? null,
      idempotentReplay: true,
    };
  }

  const plan = await resolveActiveSubscriptionPlan({
    planId: params.planId,
    planCode: params.planCode,
  });

  const { coupon, discountInPaise, finalAmountInPaise } = await calculateDiscountWithCoupon({
    planCode: plan.code,
    baseAmountInPaise: plan.priceInPaise,
    couponCode: params.couponCode,
  });

  if (finalAmountInPaise <= 0) {
    throw new ApiError(
      400,
      "ZERO_AMOUNT_ORDER",
      "Discount reduces payable amount to zero; contact support for complimentary activation."
    );
  }

  const txnRef = `DXTXN-${Date.now()}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
  const order = await createRazorpayOrder({
    amountInPaise: finalAmountInPaise,
    currency: plan.currency,
    receipt: txnRef,
    notes: {
      ownerId: params.ownerId,
      planCode: plan.code,
      txnRef,
    },
  });

  const [txn] = await db
    .insert(paymentTransactions)
    .values({
      transactionRef: txnRef,
      ownerId: params.ownerId,
      planId: plan.id,
      couponId: coupon?.id ?? null,
      amountInPaise: finalAmountInPaise,
      discountInPaise,
      currency: plan.currency,
      paymentMethod: "razorpay",
      status: "pending",
      razorpayOrderId: order.id,
      idempotencyKey: params.idempotencyKey,
      metadata: {
        isSimulatedOrder: order.isSimulated,
        planCode: plan.code,
      },
    })
    .returning();

  await recordOwnerActivityEvent({
    ownerId: params.ownerId,
    eventType: "subscription_order_created",
    description: `Created Razorpay order ${order.id} for ${plan.name}`,
    metadata: { transactionId: txn.id, amountInPaise: finalAmountInPaise },
  });

  return {
    transactionId: txn.id,
    transactionRef: txn.transactionRef,
    razorpayOrderId: txn.razorpayOrderId,
    razorpayKeyId: getRazorpayPublicKeyId(),
    amountInPaise: txn.amountInPaise,
    discountInPaise: txn.discountInPaise,
    currency: txn.currency,
    status: txn.status,
    plan: {
      id: plan.id,
      code: plan.code,
      name: plan.name,
      durationDays: plan.durationDays,
    },
    idempotentReplay: false,
  };
}

export async function activatePaidSubscriptionFromTransaction(params: {
  transactionId: string;
  razorpayPaymentId: string;
  razorpaySignature?: string | null;
  paymentMethod?: string;
  metadataPatch?: Record<string, unknown>;
}) {
  const db = getDb();
  const now = new Date();

  const [txn] = await db
    .select()
    .from(paymentTransactions)
    .where(eq(paymentTransactions.id, params.transactionId))
    .limit(1);

  if (!txn) {
    throw new ApiError(404, "TRANSACTION_NOT_FOUND", "Payment transaction not found");
  }

  // Idempotency: if already marked successful, never double-extend subscription
  if (txn.status === "successful") {
    const authSub = await getAuthoritativeOwnerSubscription(txn.ownerId);
    return { transaction: txn, subscription: authSub, alreadyVerified: true };
  }

  const claimedMetadata = {
    ...(txn.metadata ?? {}),
    ...(params.metadataPatch ?? {}),
  };

  // Atomic claim prevents duplicate subscription rows when verify-payment + webhook/client race
  const [claimedTxn] = await db
    .update(paymentTransactions)
    .set({
      status: "successful",
      razorpayPaymentId: params.razorpayPaymentId,
      razorpaySignature: params.razorpaySignature ?? txn.razorpaySignature,
      paymentMethod: params.paymentMethod ?? txn.paymentMethod,
      failureReason: null,
      paidAt: now,
      updatedAt: now,
      metadata: claimedMetadata,
    })
    .where(
      and(
        eq(paymentTransactions.id, txn.id),
        inArray(paymentTransactions.status, ["pending", "failed"])
      )
    )
    .returning();

  if (!claimedTxn) {
    for (let attempt = 0; attempt < 3; attempt++) {
      const [latestTxn] = await db
        .select()
        .from(paymentTransactions)
        .where(eq(paymentTransactions.id, txn.id))
        .limit(1);
      if (latestTxn?.status === "successful" && (latestTxn.subscriptionId || attempt === 2)) {
        const authSub = await getAuthoritativeOwnerSubscription(txn.ownerId);
        return { transaction: latestTxn, subscription: authSub, alreadyVerified: true };
      }
      await new Promise((resolve) => setTimeout(resolve, 150));
    }
    throw new ApiError(409, "PAYMENT_CONCURRENT_UPDATE", "Payment is already being processed");
  }

  const [plan] = await db
    .select()
    .from(subscriptionPlans)
    .where(eq(subscriptionPlans.id, txn.planId))
    .limit(1);

  if (!plan) {
    throw new ApiError(404, "PLAN_NOT_FOUND", "Associated subscription plan not found");
  }

  // Check if owner has an active/expiring_soon subscription to extend from its expiryDate, else start now
  const [currentSub] = await db
    .select()
    .from(subscriptions)
    .where(eq(subscriptions.ownerId, txn.ownerId))
    .orderBy(desc(subscriptions.createdAt))
    .limit(1);

  const baseStart =
    currentSub &&
    (currentSub.status === "active" || currentSub.status === "expiring_soon") &&
    currentSub.expiryDate.getTime() > now.getTime()
      ? currentSub.expiryDate
      : now;

  const newExpiry = new Date(baseStart.getTime() + plan.durationDays * 24 * 60 * 60 * 1000);

  const [createdSub] = await db
    .insert(subscriptions)
    .values({
      ownerId: txn.ownerId,
      planId: plan.id,
      status: "active",
      startDate: now,
      expiryDate: newExpiry,
      autoRenew: false,
      amountInPaise: txn.amountInPaise,
      discountInPaise: txn.discountInPaise,
      couponId: txn.couponId,
      lastVerifiedAt: now,
      notes: `Activated via payment ${params.razorpayPaymentId}`,
    })
    .returning();

  const [updatedTxn] = await db
    .update(paymentTransactions)
    .set({
      subscriptionId: createdSub.id,
      updatedAt: new Date(),
    })
    .where(eq(paymentTransactions.id, claimedTxn.id))
    .returning();

  if (txn.couponId) {
    await db
      .update(coupons)
      .set({ usedCount: sql`${coupons.usedCount} + 1`, updatedAt: now })
      .where(eq(coupons.id, txn.couponId));

    await db.insert(couponRedemptions).values({
      couponId: txn.couponId,
      ownerId: txn.ownerId,
      subscriptionId: createdSub.id,
      paymentTransactionId: txn.id,
      discountAppliedInPaise: txn.discountInPaise,
    });
  }

  await recordOwnerActivityEvent({
    ownerId: txn.ownerId,
    eventType: "payment_verified",
    description: `Verified payment ${params.razorpayPaymentId} and activated ${plan.name}`,
    metadata: {
      transactionId: txn.id,
      subscriptionId: createdSub.id,
      expiryDate: newExpiry.toISOString(),
    },
  });

  const authSub = await getAuthoritativeOwnerSubscription(txn.ownerId);
  return { transaction: updatedTxn, subscription: authSub, alreadyVerified: false };
}

export async function verifyAndroidRazorpayPayment(params: {
  ownerId: string;
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
}) {
  const db = getDb();
  const normalizedOrderId = params.razorpayOrderId.trim();
  const normalizedPaymentId = params.razorpayPaymentId.trim();
  const normalizedSignature = params.razorpaySignature.trim();

  const [txn] = await db
    .select()
    .from(paymentTransactions)
    .where(
      and(
        eq(paymentTransactions.razorpayOrderId, normalizedOrderId),
        eq(paymentTransactions.ownerId, params.ownerId)
      )
    )
    .limit(1);

  if (!txn) {
    throw new ApiError(404, "ORDER_NOT_FOUND", "Payment order not found for this owner");
  }

  if (txn.status === "successful") {
    const authSub = await getAuthoritativeOwnerSubscription(params.ownerId);
    return { transaction: txn, subscription: authSub, alreadyVerified: true };
  }

  const signatureValid = verifyRazorpayPaymentSignature({
    razorpayOrderId: normalizedOrderId,
    razorpayPaymentId: normalizedPaymentId,
    razorpaySignature: normalizedSignature,
  });

  const existingMeta = (txn.metadata ?? {}) as Record<string, unknown>;
  const isSimulated = Boolean(existingMeta.isSimulatedOrder);
  let resolvedPaymentId = normalizedPaymentId;
  let resolvedMethod: string | undefined;
  let metadataPatch: Record<string, unknown> = {
    verifiedVia: "hmac_signature",
    signatureMatched: signatureValid,
    lastVerifiedAt: new Date().toISOString(),
  };

  if (!signatureValid) {
    if (isSimulated) {
      await db
        .update(paymentTransactions)
        .set({
          status: "failed",
          failureReason: "Razorpay signature verification failed",
          metadata: {
            ...existingMeta,
            attemptedPaymentId: normalizedPaymentId,
            receivedSignatureLength: normalizedSignature.length,
            signatureMatched: false,
            lastVerifyAttemptAt: new Date().toISOString(),
          },
          updatedAt: new Date(),
        })
        .where(eq(paymentTransactions.id, txn.id));

      throw new ApiError(
        400,
        "INVALID_PAYMENT_SIGNATURE",
        "Payment signature verification failed. Plan will not be activated."
      );
    }

    const gatewayCheck = await verifyRazorpayPaymentWithGatewayApi({
      razorpayOrderId: normalizedOrderId,
      razorpayPaymentId: normalizedPaymentId,
      expectedAmountInPaise: txn.amountInPaise,
      expectedCurrency: txn.currency,
    });

    if (!gatewayCheck.verified) {
      await db
        .update(paymentTransactions)
        .set({
          status: "failed",
          failureReason: gatewayCheck.reason || "Razorpay signature verification failed",
          metadata: {
            ...existingMeta,
            attemptedPaymentId: normalizedPaymentId,
            receivedSignatureLength: normalizedSignature.length,
            signatureMatched: false,
            gatewayCheckReason: gatewayCheck.reason,
            gatewayUnavailable: Boolean(gatewayCheck.unavailable),
            lastVerifyAttemptAt: new Date().toISOString(),
          },
          updatedAt: new Date(),
        })
        .where(eq(paymentTransactions.id, txn.id));

      throw new ApiError(
        400,
        "INVALID_PAYMENT_SIGNATURE",
        gatewayCheck.reason
          ? `Payment verification failed: ${gatewayCheck.reason}`
          : "Payment signature verification failed. Plan will not be activated."
      );
    }

    console.warn(
      `[DukaanX Payment] Client HMAC signature mismatched for order ${normalizedOrderId}, verified authoritatively via Razorpay API (${gatewayCheck.payment.paymentId})`
    );
    resolvedPaymentId = gatewayCheck.payment.paymentId;
    resolvedMethod = gatewayCheck.payment.method;
    metadataPatch = {
      verifiedVia: "razorpay_api_fallback",
      signatureMatched: false,
      clientPaymentId: normalizedPaymentId,
      receivedSignatureLength: normalizedSignature.length,
      gatewayPaymentStatus: gatewayCheck.payment.status,
      lastVerifiedAt: new Date().toISOString(),
    };
  } else if (!isSimulated) {
    const gatewayEnrich = await verifyRazorpayPaymentWithGatewayApi({
      razorpayOrderId: normalizedOrderId,
      razorpayPaymentId: normalizedPaymentId,
      expectedAmountInPaise: txn.amountInPaise,
      expectedCurrency: txn.currency,
    });
    if (gatewayEnrich.verified) {
      resolvedPaymentId = gatewayEnrich.payment.paymentId;
      resolvedMethod = gatewayEnrich.payment.method;
      metadataPatch = {
        ...metadataPatch,
        verifiedVia: "hmac_and_gateway",
        gatewayPaymentStatus: gatewayEnrich.payment.status,
      };
    }
  }

  return activatePaidSubscriptionFromTransaction({
    transactionId: txn.id,
    razorpayPaymentId: resolvedPaymentId,
    razorpaySignature: normalizedSignature,
    paymentMethod: resolvedMethod,
    metadataPatch,
  });
}

export async function processRazorpayWebhook(params: {
  rawBody: string;
  signatureHeader: string | null;
  eventIdHeader: string | null;
}) {
  const db = getDb();
  const signatureValid = verifyRazorpayWebhookSignature(params.rawBody, params.signatureHeader);

  let payload: Record<string, unknown>;
  try {
    payload = JSON.parse(params.rawBody) as Record<string, unknown>;
  } catch {
    throw new ApiError(400, "INVALID_JSON", "Invalid webhook payload JSON");
  }

  const eventType = String(payload.event || "unknown");
  const payloadObj = payload.payload as Record<string, { entity?: Record<string, unknown> }> | undefined;
  const paymentEntity = payloadObj?.payment?.entity;
  const refundEntity = payloadObj?.refund?.entity;

  const derivedEventId =
    params.eventIdHeader ||
    `${eventType}:${String(paymentEntity?.id || refundEntity?.id || Date.now())}`;

  // Idempotency check on webhook event ID
  const [existingEvent] = await db
    .select()
    .from(paymentWebhookEvents)
    .where(eq(paymentWebhookEvents.eventId, derivedEventId))
    .limit(1);

  if (existingEvent) {
    return { duplicate: true, eventId: derivedEventId, signatureValid: existingEvent.signatureValid };
  }

  const [recorded] = await db
    .insert(paymentWebhookEvents)
    .values({
      provider: "razorpay",
      eventId: derivedEventId,
      eventType,
      signatureValid,
      processed: false,
      payload,
    })
    .returning();

  if (!signatureValid) {
    await db
      .update(paymentWebhookEvents)
      .set({ processingError: "Invalid webhook HMAC signature", processedAt: new Date() })
      .where(eq(paymentWebhookEvents.id, recorded.id));
    throw new ApiError(401, "INVALID_WEBHOOK_SIGNATURE", "Webhook signature verification failed");
  }

  try {
    if (eventType === "payment.captured" && paymentEntity) {
      const orderId = String(paymentEntity.order_id || "");
      const paymentId = String(paymentEntity.id || "");
      const method = String(paymentEntity.method || "razorpay");

      if (orderId && paymentId) {
        const [txn] = await db
          .select()
          .from(paymentTransactions)
          .where(eq(paymentTransactions.razorpayOrderId, orderId))
          .limit(1);

        if (txn) {
          await activatePaidSubscriptionFromTransaction({
            transactionId: txn.id,
            razorpayPaymentId: paymentId,
            paymentMethod: method,
          });
        }
      }
    } else if (eventType === "payment.failed" && paymentEntity) {
      const orderId = String(paymentEntity.order_id || "");
      const reason = String(paymentEntity.error_description || "Payment failed");
      if (orderId) {
        await db
          .update(paymentTransactions)
          .set({
            status: "failed",
            failureReason: reason,
            updatedAt: new Date(),
          })
          .where(
            and(
              eq(paymentTransactions.razorpayOrderId, orderId),
              eq(paymentTransactions.status, "pending")
            )
          );
      }
    } else if (eventType === "refund.processed" && refundEntity) {
      const paymentId = String(refundEntity.payment_id || "");
      const refundId = String(refundEntity.id || "");
      const amount = Number(refundEntity.amount || 0);
      if (paymentId) {
        await db
          .update(paymentTransactions)
          .set({
            status: "refunded",
            razorpayRefundId: refundId,
            refundAmountInPaise: amount || undefined,
            refundedAt: new Date(),
            updatedAt: new Date(),
          })
          .where(eq(paymentTransactions.razorpayPaymentId, paymentId));
      }
    }

    await db
      .update(paymentWebhookEvents)
      .set({ processed: true, processedAt: new Date() })
      .where(eq(paymentWebhookEvents.id, recorded.id));

    return { duplicate: false, eventId: derivedEventId, eventType, processed: true };
  } catch (err) {
    await db
      .update(paymentWebhookEvents)
      .set({
        processingError: err instanceof Error ? err.message : "Webhook processing failed",
        processedAt: new Date(),
      })
      .where(eq(paymentWebhookEvents.id, recorded.id));
    throw err;
  }
}

export async function getAllActivePlans() {
  const db = getDb();
  return db
    .select()
    .from(subscriptionPlans)
    .where(eq(subscriptionPlans.isActive, true))
    .orderBy(subscriptionPlans.sortOrder);
}

export async function getOwnerPaymentHistory(ownerId: string) {
  const db = getDb();
  const rows = await db
    .select({
      transaction: paymentTransactions,
      planName: subscriptionPlans.name,
      planCode: subscriptionPlans.code,
    })
    .from(paymentTransactions)
    .innerJoin(subscriptionPlans, eq(paymentTransactions.planId, subscriptionPlans.id))
    .where(eq(paymentTransactions.ownerId, ownerId))
    .orderBy(desc(paymentTransactions.createdAt))
    .limit(50);

  return rows.map((r) => ({
    id: r.transaction.id,
    transactionRef: r.transaction.transactionRef,
    planName: r.planName,
    planCode: r.planCode,
    amountInPaise: r.transaction.amountInPaise,
    discountInPaise: r.transaction.discountInPaise,
    currency: r.transaction.currency,
    paymentMethod: r.transaction.paymentMethod,
    status: r.transaction.status,
    razorpayOrderId: r.transaction.razorpayOrderId,
    razorpayPaymentId: r.transaction.razorpayPaymentId,
    paidAt: r.transaction.paidAt?.toISOString() ?? null,
    refundedAt: r.transaction.refundedAt?.toISOString() ?? null,
    createdAt: r.transaction.createdAt.toISOString(),
  }));
}

export async function grantInitialTrialIfEligible(ownerId: string) {
  const db = getDb();
  const [existing] = await db
    .select({ id: subscriptions.id })
    .from(subscriptions)
    .where(eq(subscriptions.ownerId, ownerId))
    .limit(1);

  if (existing) return null;

  const [monthlyPlan] = await db
    .select()
    .from(subscriptionPlans)
    .where(eq(subscriptionPlans.code, "monthly"))
    .limit(1);

  if (!monthlyPlan || monthlyPlan.trialDays <= 0) return null;

  const now = new Date();
  const expiry = new Date(now.getTime() + monthlyPlan.trialDays * 24 * 60 * 60 * 1000);

  const [trialSub] = await db
    .insert(subscriptions)
    .values({
      ownerId,
      planId: monthlyPlan.id,
      status: "free_trial",
      startDate: now,
      expiryDate: expiry,
      amountInPaise: 0,
      discountInPaise: 0,
      notes: `Automatic ${monthlyPlan.trialDays}-day free trial on registration`,
    })
    .returning();

  return trialSub;
}
