import { eq, and, isNull } from "drizzle-orm";
import { getDb } from "@/server/db";
import { coupons } from "@/server/db/schema";
import { apiOk, ApiError, handleApiError, requireAdmin } from "@/server/auth/guards";
import { adminUpdateCouponSchema } from "@/server/validators/schemas";
import { recordAdminAuditLog } from "@/server/services/audit";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdmin(request, "coupons.write");
    const { id } = await context.params;
    const body = await request.json();
    const input = adminUpdateCouponSchema.parse(body);
    const db = getDb();

    const [existing] = await db
      .select()
      .from(coupons)
      .where(and(eq(coupons.id, id), isNull(coupons.deletedAt)))
      .limit(1);

    if (!existing) {
      throw new ApiError(404, "COUPON_NOT_FOUND", "Coupon not found");
    }

    const [updated] = await db
      .update(coupons)
      .set({
        ...(input.code ? { code: input.code } : {}),
        ...(input.title ? { title: input.title.trim() } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.campaignType ? { campaignType: input.campaignType } : {}),
        ...(input.discountType ? { discountType: input.discountType } : {}),
        ...(input.discountValue !== undefined ? { discountValue: input.discountValue } : {}),
        ...(input.maxDiscountInPaise !== undefined ? { maxDiscountInPaise: input.maxDiscountInPaise } : {}),
        ...(input.eligiblePlanCodes ? { eligiblePlanCodes: input.eligiblePlanCodes } : {}),
        ...(input.usageLimit !== undefined ? { usageLimit: input.usageLimit } : {}),
        ...(input.startDate ? { startDate: new Date(input.startDate) } : {}),
        ...(input.expiryDate ? { expiryDate: new Date(input.expiryDate) } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        updatedAt: new Date(),
      })
      .where(eq(coupons.id, id))
      .returning();

    await recordAdminAuditLog({
      adminUserId: admin.id,
      actorEmail: admin.email,
      actionType: "coupon_updated",
      targetType: "coupon",
      targetId: id,
      summary: `Updated coupon ${updated.code} (active: ${updated.isActive})`,
      details: input,
      request,
    });

    return apiOk({ coupon: updated });
  } catch (error) {
    return handleApiError(error);
  }
}
