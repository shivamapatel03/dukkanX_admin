import { eq } from "drizzle-orm";
import { getDb } from "@/server/db";
import { paymentTransactions, shopOwners, subscriptionPlans } from "@/server/db/schema";
import { apiOk, ApiError, handleApiError, requireAdmin } from "@/server/auth/guards";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdmin(request, "payments.read");
    const { id } = await context.params;
    const db = getDb();

    const [row] = await db
      .select({
        payment: paymentTransactions,
        ownerCode: shopOwners.ownerCode,
        ownerName: shopOwners.fullName,
        ownerMobile: shopOwners.fullMobile,
        planName: subscriptionPlans.name,
      })
      .from(paymentTransactions)
      .innerJoin(shopOwners, eq(paymentTransactions.ownerId, shopOwners.id))
      .innerJoin(subscriptionPlans, eq(paymentTransactions.planId, subscriptionPlans.id))
      .where(eq(paymentTransactions.id, id))
      .limit(1);

    if (!row) {
      throw new ApiError(404, "PAYMENT_NOT_FOUND", "Payment transaction not found");
    }

    return apiOk({
      ...row.payment,
      ownerCode: row.ownerCode,
      ownerName: row.ownerName,
      ownerMobile: row.ownerMobile,
      planName: row.planName,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
