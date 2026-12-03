import { eq, and, isNull } from "drizzle-orm";
import { getDb } from "@/server/db";
import { shopOwners, shops } from "@/server/db/schema";
import { apiOk, ApiError, handleApiError, requireOwner } from "@/server/auth/guards";
import { androidOwnerUpdateSchema } from "@/server/validators/schemas";
import { recordOwnerActivityEvent } from "@/server/services/audit";

export async function GET(request: Request) {
  try {
    const authOwner = await requireOwner(request, { allowSuspended: true });
    const db = getDb();

    const [owner] = await db
      .select()
      .from(shopOwners)
      .where(and(eq(shopOwners.id, authOwner.id), isNull(shopOwners.deletedAt)))
      .limit(1);

    if (!owner) {
      throw new ApiError(404, "OWNER_NOT_FOUND", "Owner account not found");
    }

    const [primaryShop] = await db
      .select()
      .from(shops)
      .where(and(eq(shops.ownerId, owner.id), isNull(shops.deletedAt)))
      .limit(1);

    return apiOk({
      ownerId: owner.id,
      ownerCode: owner.ownerCode,
      fullName: owner.fullName,
      countryCode: owner.countryCode,
      mobileNumber: owner.mobileNumber,
      fullMobile: owner.fullMobile,
      email: owner.email,
      emailVerified: owner.emailVerified,
      googleLinked: Boolean(owner.googleSub),
      accountStatus: owner.accountStatus,
      verificationStatus: owner.verificationStatus,
      registeredAt: owner.registeredAt.toISOString(),
      shop: primaryShop
        ? {
            id: primaryShop.id,
            shopName: primaryShop.shopName,
            shopType: primaryShop.shopType,
            shopAddress: primaryShop.shopAddress,
            city: primaryShop.city,
            state: primaryShop.state,
            pinCode: primaryShop.pinCode,
            gstin: primaryShop.gstin,
            contactNumber: primaryShop.contactNumber,
            upiId: primaryShop.upiId,
            shopTimings: primaryShop.shopTimings,
            shopTagline: primaryShop.shopTagline,
            currencySymbol: primaryShop.currencySymbol,
            isGstEnabled: primaryShop.isGstEnabled,
            isGstInclusive: primaryShop.isGstInclusive,
          }
        : null,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: Request) {
  try {
    const authOwner = await requireOwner(request);
    const body = await request.json();
    const input = androidOwnerUpdateSchema.parse(body);
    const db = getDb();
    const now = new Date();

    const normalizedNextEmail =
      input.email !== undefined ? (input.email ? input.email.toLowerCase().trim() : null) : undefined;

    const [updated] = await db
      .update(shopOwners)
      .set({
        ...(input.fullName !== undefined ? { fullName: input.fullName.trim() } : {}),
        ...(normalizedNextEmail !== undefined
          ? {
              email: normalizedNextEmail,
              ...(normalizedNextEmail !== authOwner.email ? { emailVerified: false } : {}),
            }
          : {}),
        lastActiveAt: now,
        updatedAt: now,
      })
      .where(eq(shopOwners.id, authOwner.id))
      .returning();

    await recordOwnerActivityEvent({
      ownerId: authOwner.id,
      eventType: "profile_updated",
      description: "Owner updated central profile fields",
    });

    return apiOk({
      ownerId: updated.id,
      ownerCode: updated.ownerCode,
      fullName: updated.fullName,
      mobileNumber: updated.mobileNumber,
      fullMobile: updated.fullMobile,
      email: updated.email,
      emailVerified: updated.emailVerified,
      googleLinked: Boolean(updated.googleSub),
      accountStatus: updated.accountStatus,
      verificationStatus: updated.verificationStatus,
      registeredAt: updated.registeredAt.toISOString(),
    });
  } catch (error) {
    return handleApiError(error);
  }
}
