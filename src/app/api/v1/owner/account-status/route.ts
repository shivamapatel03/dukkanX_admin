import { eq, and, isNull } from "drizzle-orm";
import { getDb } from "@/server/db";
import { shopOwners } from "@/server/db/schema";
import { apiOk, ApiError, handleApiError, requireOwner } from "@/server/auth/guards";
import { getAuthoritativeOwnerSubscription } from "@/server/services/subscription.service";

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

    await db
      .update(shopOwners)
      .set({ lastActiveAt: new Date() })
      .where(eq(shopOwners.id, owner.id));

    const subscription = await getAuthoritativeOwnerSubscription(owner.id);

    return apiOk({
      ownerId: owner.id,
      ownerCode: owner.ownerCode,
      accountStatus: owner.accountStatus,
      verificationStatus: owner.verificationStatus,
      subscriptionStatus: subscription.status,
      premiumAccessAllowed: subscription.premiumAccessAllowed && owner.accountStatus === "active",
      localPosAllowed: true,
      checkedAt: new Date().toISOString(),
    });
  } catch (error) {
    return handleApiError(error);
  }
}
