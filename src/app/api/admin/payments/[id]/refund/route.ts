import { eq } from "drizzle-orm";
import { getDb } from "@/server/db";
import { paymentTransactions, subscriptions } from "@/server/db/schema";
import { apiOk, ApiError, handleApiError, requireAdmin } from "@/server/auth/guards";
import { adminRefundPaymentSchema } from "@/server/validators/schemas";
import { processRazorpayRefund } from "@/server/integrations/razorpay";
import { recordAdminAuditLog, recordOwnerActivityEvent } from "@/server/services/audit";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdmin(request, "payments.refund");
    const { id } = await context.params;
    const body = await request.json();
    const input = adminRefundPaymentSchema.parse(body);
    const db = getDb();
    const now = new Date();

    const [txn] = await db
      .select()
      .from(paymentTransactions)
      .where(eq(paymentTransactions.id, id))
      .limit(1);

    if (!txn) {
      throw new ApiError(404, "PAYMENT_NOT_FOUND", "Payment transaction not found");
    }

    if (txn.status !== "successful") {
      throw new ApiError(400, "REFUND_NOT_ELIGIBLE", "Only successful payments can be refunded");
    }

    if (!txn.razorpayPaymentId) {
      throw new ApiError(400, "MISSING_RAZORPAY_PAYMENT_ID", "Transaction has no Razorpay payment ID");
    }

    const refundAmount = input.amountInPaise ?? txn.amountInPaise;
    if (refundAmount > txn.amountInPaise) {
      throw new ApiError(400, "INVALID_REFUND_AMOUNT", "Refund amount exceeds captured payment");
    }

    const rzpRefund = await processRazorpayRefund({
      razorpayPaymentId: txn.razorpayPaymentId,
      amountInPaise: refundAmount,
      reason: input.reason,
    });

    const [updatedTxn] = await db
      .update(paymentTransactions)
      .set({
        status: "refunded",
        razorpayRefundId: rzpRefund.refundId,
        refundAmountInPaise: refundAmount,
        refundReason: input.reason,
        refundedAt: now,
        updatedAt: now,
      })
      .where(eq(paymentTransactions.id, txn.id))
      .returning();

    if (txn.subscriptionId) {
      await db
        .update(subscriptions)
        .set({
          status: "cancelled",
          cancelledAt: now,
          cancellationReason: `Refund processed: ${input.reason}`,
          updatedAt: now,
        })
        .where(eq(subscriptions.id, txn.subscriptionId));
    }

    await recordOwnerActivityEvent({
      ownerId: txn.ownerId,
      eventType: "payment_refunded",
      description: `Refunded ${refundAmount / 100} INR for transaction ${txn.transactionRef}`,
      metadata: { refundId: rzpRefund.refundId, reason: input.reason },
    });

    await recordAdminAuditLog({
      adminUserId: admin.id,
      actorEmail: admin.email,
      actionType: "payment_refunded",
      targetType: "payment_transaction",
      targetId: txn.id,
      targetOwnerId: txn.ownerId,
      summary: `Processed refund ${rzpRefund.refundId} (₹${(refundAmount / 100).toFixed(2)}) for ${txn.transactionRef}`,
      details: { refundAmount, reason: input.reason, simulated: rzpRefund.isSimulated },
      request,
    });

    return apiOk({ payment: updatedTxn, refund: rzpRefund });
  } catch (error) {
    return handleApiError(error);
  }
}
