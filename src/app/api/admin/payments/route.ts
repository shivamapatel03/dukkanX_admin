import { NextResponse } from "next/server";
import { and, desc, eq, gte, ilike, lte, or } from "drizzle-orm";
import { getDb } from "@/server/db";
import { paymentTransactions, shopOwners, subscriptionPlans } from "@/server/db/schema";
import { apiOk, handleApiError, requireAdmin } from "@/server/auth/guards";
import { toCsv } from "@/lib/utils";

export async function GET(request: Request) {
  try {
    await requireAdmin(request, "payments.read");
    const db = getDb();
    const url = new URL(request.url);

    const search = url.searchParams.get("search")?.trim() || "";
    const status = url.searchParams.get("status") || "";
    const ownerId = url.searchParams.get("ownerId") || "";
    const from = url.searchParams.get("from");
    const to = url.searchParams.get("to");
    const isCsv = url.searchParams.get("export") === "csv";

    const conditions = [];
    if (status) {
      conditions.push(eq(paymentTransactions.status, status as typeof paymentTransactions.status.enumValues[number]));
    }
    if (ownerId) {
      conditions.push(eq(paymentTransactions.ownerId, ownerId));
    }
    if (from) {
      conditions.push(gte(paymentTransactions.createdAt, new Date(from)));
    }
    if (to) {
      conditions.push(lte(paymentTransactions.createdAt, new Date(to)));
    }
    if (search) {
      const pat = `%${search}%`;
      conditions.push(
        or(
          ilike(paymentTransactions.transactionRef, pat),
          ilike(paymentTransactions.razorpayPaymentId, pat),
          ilike(paymentTransactions.razorpayOrderId, pat),
          ilike(shopOwners.fullName, pat),
          ilike(shopOwners.ownerCode, pat),
          ilike(shopOwners.fullMobile, pat)
        )!
      );
    }

    const rows = await db
      .select({
        payment: paymentTransactions,
        ownerCode: shopOwners.ownerCode,
        ownerName: shopOwners.fullName,
        ownerMobile: shopOwners.fullMobile,
        planName: subscriptionPlans.name,
        planCode: subscriptionPlans.code,
      })
      .from(paymentTransactions)
      .innerJoin(shopOwners, eq(paymentTransactions.ownerId, shopOwners.id))
      .innerJoin(subscriptionPlans, eq(paymentTransactions.planId, subscriptionPlans.id))
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(paymentTransactions.createdAt))
      .limit(300);

    const items = rows.map((r) => ({
      id: r.payment.id,
      transactionRef: r.payment.transactionRef,
      ownerId: r.payment.ownerId,
      ownerCode: r.ownerCode,
      ownerName: r.ownerName,
      ownerMobile: r.ownerMobile,
      subscriptionId: r.payment.subscriptionId,
      planName: r.planName,
      planCode: r.planCode,
      amountInPaise: r.payment.amountInPaise,
      discountInPaise: r.payment.discountInPaise,
      currency: r.payment.currency,
      paymentMethod: r.payment.paymentMethod,
      status: r.payment.status,
      razorpayOrderId: r.payment.razorpayOrderId,
      razorpayPaymentId: r.payment.razorpayPaymentId,
      razorpayRefundId: r.payment.razorpayRefundId,
      paidAt: r.payment.paidAt?.toISOString() ?? null,
      refundedAt: r.payment.refundedAt?.toISOString() ?? null,
      createdAt: r.payment.createdAt.toISOString(),
    }));

    if (isCsv) {
      const csv = toCsv(
        [
          "Transaction Ref",
          "Owner ID",
          "Owner Name",
          "Subscription ID",
          "Plan",
          "Amount (INR)",
          "Currency",
          "Method",
          "Status",
          "Razorpay Payment ID",
          "Razorpay Order ID",
          "Date",
        ],
        items.map((p) => [
          p.transactionRef,
          p.ownerCode,
          p.ownerName,
          p.subscriptionId ?? "",
          p.planName,
          (p.amountInPaise / 100).toFixed(2),
          p.currency,
          p.paymentMethod,
          p.status,
          p.razorpayPaymentId ?? "",
          p.razorpayOrderId ?? "",
          p.paidAt ?? p.createdAt,
        ])
      );
      return new NextResponse(csv, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="dukaanx-payments-${new Date().toISOString().slice(0, 10)}.csv"`,
        },
      });
    }

    return apiOk({ items });
  } catch (error) {
    return handleApiError(error);
  }
}
