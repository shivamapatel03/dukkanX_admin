import { eq, and, isNull } from "drizzle-orm";
import { getDb } from "@/server/db";
import { shopOwners, shops } from "@/server/db/schema";
import { apiOk, handleApiError, requireOwner } from "@/server/auth/guards";
import { androidShopSchema } from "@/server/validators/schemas";
import { recordOwnerActivityEvent } from "@/server/services/audit";

async function syncOwnerMobileIfMissing(ownerId: string, currentFullMobile: string | null, contactNumber?: string | null) {
  if (currentFullMobile || !contactNumber) return;
  const digits = contactNumber.replace(/\D/g, "");
  if (digits.length < 10) return;
  const mobile10 = digits.slice(-10);
  const fullMobile = `+91${mobile10}`;
  const db = getDb();
  const [taken] = await db
    .select({ id: shopOwners.id })
    .from(shopOwners)
    .where(eq(shopOwners.fullMobile, fullMobile))
    .limit(1);
  if (!taken) {
    await db
      .update(shopOwners)
      .set({ mobileNumber: mobile10, fullMobile, updatedAt: new Date() })
      .where(eq(shopOwners.id, ownerId));
  }
}

export async function POST(request: Request) {
  try {
    const authOwner = await requireOwner(request);
    const body = await request.json();
    const input = androidShopSchema.parse(body);
    const db = getDb();
    const now = new Date();

    await syncOwnerMobileIfMissing(authOwner.id, authOwner.fullMobile, input.contactNumber);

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
