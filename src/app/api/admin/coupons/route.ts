import { desc, isNull } from "drizzle-orm";
import { getDb } from "@/server/db";
import { coupons } from "@/server/db/schema";
import { apiOk, handleApiError, requireAdmin } from "@/server/auth/guards";
import { adminCouponSchema } from "@/server/validators/schemas";
import { recordAdminAuditLog } from "@/server/services/audit";

export async function GET(request: Request) {
  try {
    await requireAdmin(request, "coupons.read");
    const db = getDb();
    const items = await db
      .select()
      .from(coupons)
      .where(isNull(coupons.deletedAt))
      .orderBy(desc(coupons.createdAt));

    return apiOk({ items });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const admin = await requireAdmin(request, "coupons.write");
    const body = await request.json();
    const input = adminCouponSchema.parse(body);
    const db = getDb();

    const [coupon] = await db
      .insert(coupons)
      .values({
        code: input.code,
        title: input.title.trim(),
        description: input.description,
        campaignType: input.campaignType,
        discountType: input.discountType,
        discountValue: input.discountValue,
        maxDiscountInPaise: input.maxDiscountInPaise ?? null,
        eligiblePlanCodes: input.eligiblePlanCodes,
        usageLimit: input.usageLimit ?? null,
        startDate: new Date(input.startDate),
        expiryDate: new Date(input.expiryDate),
        isActive: input.isActive,
        createdByAdminId: admin.id,
      })
      .returning();

    await recordAdminAuditLog({
      adminUserId: admin.id,
      actorEmail: admin.email,
      actionType: "coupon_created",
      targetType: "coupon",
      targetId: coupon.id,
      summary: `Created coupon ${coupon.code} (${coupon.discountType} ${coupon.discountValue})`,
      details: input,
      request,
    });

    return apiOk({ coupon }, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
