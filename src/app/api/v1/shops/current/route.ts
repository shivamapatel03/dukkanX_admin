import { eq, and, isNull } from "drizzle-orm";
import { getDb } from "@/server/db";
import { shops } from "@/server/db/schema";
import { apiOk, ApiError, handleApiError, requireOwner } from "@/server/auth/guards";
import { androidShopPatchSchema } from "@/server/validators/schemas";
import { recordOwnerActivityEvent } from "@/server/services/audit";

export async function GET(request: Request) {
  try {
    const authOwner = await requireOwner(request, { allowSuspended: true });
    const db = getDb();

    const [shop] = await db
      .select()
      .from(shops)
      .where(and(eq(shops.ownerId, authOwner.id), isNull(shops.deletedAt)))
      .limit(1);

    if (!shop) {
      throw new ApiError(404, "SHOP_NOT_FOUND", "Shop profile has not been created yet");
    }

    return apiOk(shop);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const authOwner = await requireOwner(request);
    const body = await request.json();
    const input = androidShopPatchSchema.parse(body);
    const db = getDb();
    const now = new Date();

    const [shop] = await db
      .select()
      .from(shops)
      .where(and(eq(shops.ownerId, authOwner.id), isNull(shops.deletedAt)))
      .limit(1);

    if (!shop) {
      throw new ApiError(404, "SHOP_NOT_FOUND", "Shop profile not found");
    }

    const [updated] = await db
      .update(shops)
      .set({
        ...(input.shopName !== undefined ? { shopName: input.shopName.trim() } : {}),
        ...(input.shopType !== undefined ? { shopType: input.shopType } : {}),
        ...(input.shopAddress !== undefined ? { shopAddress: input.shopAddress } : {}),
        ...(input.city !== undefined ? { city: input.city } : {}),
        ...(input.state !== undefined ? { state: input.state } : {}),
        ...(input.pinCode !== undefined ? { pinCode: input.pinCode } : {}),
        ...(input.gstin !== undefined ? { gstin: input.gstin } : {}),
        ...(input.contactNumber !== undefined ? { contactNumber: input.contactNumber } : {}),
        ...(input.upiId !== undefined ? { upiId: input.upiId?.trim() || null } : {}),
        ...(input.shopTimings !== undefined
          ? { shopTimings: input.shopTimings.trim() || shop.shopTimings }
          : {}),
        ...(input.shopTagline !== undefined ? { shopTagline: input.shopTagline.trim() } : {}),
        ...(input.currencySymbol !== undefined ? { currencySymbol: input.currencySymbol.trim() || "₹" } : {}),
        ...(input.isGstEnabled !== undefined ? { isGstEnabled: input.isGstEnabled } : {}),
        ...(input.isGstInclusive !== undefined ? { isGstInclusive: input.isGstInclusive } : {}),
        updatedAt: now,
      })
      .where(eq(shops.id, shop.id))
      .returning();

    await recordOwnerActivityEvent({
      ownerId: authOwner.id,
      eventType: "shop_updated",
      description: `Updated shop profile "${updated.shopName}"`,
    });

    return apiOk(updated);
  } catch (error) {
    return handleApiError(error);
  }
}
