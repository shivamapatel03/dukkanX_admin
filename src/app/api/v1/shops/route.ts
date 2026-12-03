import { eq, and, isNull } from "drizzle-orm";
import { getDb } from "@/server/db";
import { shops } from "@/server/db/schema";
import { apiOk, handleApiError, requireOwner } from "@/server/auth/guards";
import { androidShopSchema } from "@/server/validators/schemas";
import { recordOwnerActivityEvent } from "@/server/services/audit";

export async function POST(request: Request) {
  try {
    const authOwner = await requireOwner(request);
    const body = await request.json();
    const input = androidShopSchema.parse(body);
    const db = getDb();
    const now = new Date();

    const [existingPrimary] = await db
      .select()
      .from(shops)
      .where(and(eq(shops.ownerId, authOwner.id), eq(shops.isPrimary, true), isNull(shops.deletedAt)))
      .limit(1);

    if (existingPrimary) {
      const [updated] = await db
        .update(shops)
        .set({
          shopName: input.shopName.trim(),
          shopType: input.shopType,
          shopAddress: input.shopAddress,
          city: input.city,
          state: input.state,
          pinCode: input.pinCode,
          gstin: input.gstin ?? null,
          contactNumber: input.contactNumber ?? null,
          ...(input.upiId !== undefined ? { upiId: input.upiId?.trim() || null } : {}),
          ...(input.shopTimings !== undefined
            ? { shopTimings: input.shopTimings.trim() || existingPrimary.shopTimings }
            : {}),
          ...(input.shopTagline !== undefined ? { shopTagline: input.shopTagline.trim() } : {}),
          ...(input.currencySymbol !== undefined ? { currencySymbol: input.currencySymbol.trim() || "₹" } : {}),
          ...(input.isGstEnabled !== undefined ? { isGstEnabled: input.isGstEnabled } : {}),
          ...(input.isGstInclusive !== undefined ? { isGstInclusive: input.isGstInclusive } : {}),
          updatedAt: now,
        })
        .where(eq(shops.id, existingPrimary.id))
        .returning();

      return apiOk({ shop: updated, created: false });
    }

    const [created] = await db
      .insert(shops)
      .values({
        ownerId: authOwner.id,
        shopName: input.shopName.trim(),
        shopType: input.shopType,
        shopAddress: input.shopAddress,
        city: input.city,
        state: input.state,
        pinCode: input.pinCode,
        gstin: input.gstin ?? null,
        contactNumber: input.contactNumber ?? null,
        upiId: input.upiId?.trim() || null,
        shopTimings: input.shopTimings?.trim() || "9:00 AM - 9:00 PM",
        shopTagline: input.shopTagline?.trim() || "",
        currencySymbol: input.currencySymbol?.trim() || "₹",
        isGstEnabled: input.isGstEnabled ?? false,
        isGstInclusive: input.isGstInclusive ?? false,
        isPrimary: true,
      })
      .returning();

    await recordOwnerActivityEvent({
      ownerId: authOwner.id,
      eventType: "shop_created",
      description: `Registered shop "${created.shopName}"`,
      metadata: { shopId: created.id },
    });

    return apiOk({ shop: created, created: true }, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
