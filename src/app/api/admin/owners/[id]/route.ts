import { eq, and, isNull, desc } from "drizzle-orm";
import { getDb } from "@/server/db";
import {
  shopOwners,
  shops,
  ownerDevices,
  subscriptions,
  subscriptionPlans,
  paymentTransactions,
  ownerActivityEvents,
  ownerInternalNotes,
  adminUsers,
  ownerSessions,
  deviceNotificationTokens,
} from "@/server/db/schema";
import { apiOk, ApiError, handleApiError, requireAdmin } from "@/server/auth/guards";
import { adminUpdateOwnerSchema } from "@/server/validators/schemas";
import { recordAdminAuditLog } from "@/server/services/audit";
import { computeEffectiveStatus } from "@/server/services/subscription.service";
import { getOwnerSyncedRetailSummary } from "@/server/services/sync.service";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdmin(request, "owners.read");
    const { id } = await context.params;
    const db = getDb();
    const now = new Date();

    const [owner] = await db
      .select()
      .from(shopOwners)
      .where(and(eq(shopOwners.id, id), isNull(shopOwners.deletedAt)))
      .limit(1);

    if (!owner) {
      throw new ApiError(404, "OWNER_NOT_FOUND", "Shop owner not found");
    }

    const [shop] = await db
      .select()
      .from(shops)
      .where(and(eq(shops.ownerId, owner.id), isNull(shops.deletedAt)))
      .limit(1);

    const devices = await db
      .select({
        device: ownerDevices,
        tokenStatus: deviceNotificationTokens.tokenStatus,
      })
      .from(ownerDevices)
      .leftJoin(deviceNotificationTokens, eq(deviceNotificationTokens.deviceId, ownerDevices.id))
      .where(and(eq(ownerDevices.ownerId, owner.id), isNull(ownerDevices.deletedAt)))
      .orderBy(desc(ownerDevices.lastActiveAt));

    const ownerSubs = await db
      .select({
        sub: subscriptions,
        plan: subscriptionPlans,
      })
      .from(subscriptions)
      .innerJoin(subscriptionPlans, eq(subscriptions.planId, subscriptionPlans.id))
      .where(eq(subscriptions.ownerId, owner.id))
      .orderBy(desc(subscriptions.createdAt));

    const payments = await db
      .select({
        payment: paymentTransactions,
        planName: subscriptionPlans.name,
      })
      .from(paymentTransactions)
      .innerJoin(subscriptionPlans, eq(paymentTransactions.planId, subscriptionPlans.id))
      .where(eq(paymentTransactions.ownerId, owner.id))
      .orderBy(desc(paymentTransactions.createdAt));

    const events = await db
      .select()
      .from(ownerActivityEvents)
      .where(eq(ownerActivityEvents.ownerId, owner.id))
      .orderBy(desc(ownerActivityEvents.createdAt))
      .limit(30);

    const notes = await db
      .select({
        id: ownerInternalNotes.id,
        note: ownerInternalNotes.note,
        createdAt: ownerInternalNotes.createdAt,
        adminName: adminUsers.fullName,
        adminEmail: adminUsers.email,
      })
      .from(ownerInternalNotes)
      .innerJoin(adminUsers, eq(ownerInternalNotes.adminUserId, adminUsers.id))
      .where(eq(ownerInternalNotes.ownerId, owner.id))
      .orderBy(desc(ownerInternalNotes.createdAt));

    const syncedRetail = await getOwnerSyncedRetailSummary(owner.id);

    const enrichedSubs = ownerSubs.map((s) => ({
      ...s.sub,
      effectiveStatus: computeEffectiveStatus(s.sub.status, s.sub.expiryDate, now),
      planName: s.plan.name,
      planCode: s.plan.code,
    }));

    return apiOk({
      owner,
      shop: shop ?? null,
      accountSummary: {
        registeredDeviceCount: devices.length,
        latestAppVersion: devices[0]?.device.appVersion ?? null,
      },
      devices: devices.map((d) => ({
        ...d.device,
        tokenStatus: d.tokenStatus ?? "none",
      })),
      currentSubscription: enrichedSubs[0] ?? null,
      subscriptionHistory: enrichedSubs,
      paymentHistory: payments.map((p) => ({
        ...p.payment,
        planName: p.planName,
      })),
      activityEvents: events,
      internalNotes: notes,
      syncedRetail,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdmin(request, "owners.write");
    const { id } = await context.params;
    const body = await request.json();
    const input = adminUpdateOwnerSchema.parse(body);
    const db = getDb();
    const now = new Date();

    const [existing] = await db
      .select()
      .from(shopOwners)
      .where(and(eq(shopOwners.id, id), isNull(shopOwners.deletedAt)))
      .limit(1);

    if (!existing) {
      throw new ApiError(404, "OWNER_NOT_FOUND", "Shop owner not found");
    }

    const [updatedOwner] = await db
      .update(shopOwners)
      .set({
        ...(input.fullName !== undefined ? { fullName: input.fullName.trim() } : {}),
        ...(input.email !== undefined ? { email: input.email ? input.email.toLowerCase().trim() : null } : {}),
        ...(input.verificationStatus !== undefined ? { verificationStatus: input.verificationStatus } : {}),
        updatedAt: now,
      })
      .where(eq(shopOwners.id, id))
      .returning();

    if (input.shop) {
      const [existingShop] = await db
        .select()
        .from(shops)
        .where(and(eq(shops.ownerId, id), isNull(shops.deletedAt)))
        .limit(1);

      if (existingShop) {
        await db
          .update(shops)
          .set({
            ...(input.shop.shopName !== undefined ? { shopName: input.shop.shopName.trim() } : {}),
            ...(input.shop.shopType !== undefined ? { shopType: input.shop.shopType } : {}),
            ...(input.shop.shopAddress !== undefined ? { shopAddress: input.shop.shopAddress } : {}),
            ...(input.shop.city !== undefined ? { city: input.shop.city } : {}),
            ...(input.shop.state !== undefined ? { state: input.shop.state } : {}),
            ...(input.shop.pinCode !== undefined ? { pinCode: input.shop.pinCode } : {}),
            ...(input.shop.gstin !== undefined ? { gstin: input.shop.gstin } : {}),
            ...(input.shop.contactNumber !== undefined ? { contactNumber: input.shop.contactNumber } : {}),
            ...(input.shop.upiId !== undefined ? { upiId: input.shop.upiId?.trim() || null } : {}),
            ...(input.shop.shopTimings !== undefined ? { shopTimings: input.shop.shopTimings } : {}),
            ...(input.shop.shopTagline !== undefined ? { shopTagline: input.shop.shopTagline } : {}),
            updatedAt: now,
          })
          .where(eq(shops.id, existingShop.id));
      } else if (input.shop.shopName) {
        await db.insert(shops).values({
          ownerId: id,
          shopName: input.shop.shopName.trim(),
          shopType: input.shop.shopType ?? "Retail Store",
          shopAddress: input.shop.shopAddress ?? "",
          city: input.shop.city ?? "",
          state: input.shop.state ?? "",
          pinCode: input.shop.pinCode ?? "",
          gstin: input.shop.gstin ?? null,
          contactNumber: input.shop.contactNumber ?? null,
          upiId: input.shop.upiId?.trim() || null,
          shopTimings: input.shop.shopTimings ?? "9:00 AM - 9:00 PM",
          shopTagline: input.shop.shopTagline ?? "",
        });
      }
    }

    await recordAdminAuditLog({
      adminUserId: admin.id,
      actorEmail: admin.email,
      actionType: "owner_profile_edited",
      targetType: "shop_owner",
      targetId: id,
      targetOwnerId: id,
      summary: `Edited profile for owner ${updatedOwner.ownerCode} (${updatedOwner.fullName})`,
      details: input,
      request,
    });

    return apiOk({ owner: updatedOwner });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdmin(request, "owners.delete");
    const { id } = await context.params;
    const db = getDb();
    const now = new Date();

    const [existing] = await db
      .select()
      .from(shopOwners)
      .where(and(eq(shopOwners.id, id), isNull(shopOwners.deletedAt)))
      .limit(1);

    if (!existing) {
      throw new ApiError(404, "OWNER_NOT_FOUND", "Shop owner not found");
    }

    // Soft-delete owner, shops, revoke sessions and device tokens
    await db
      .update(shopOwners)
      .set({
        accountStatus: "deactivated",
        deletedAt: now,
        updatedAt: now,
      })
      .where(eq(shopOwners.id, id));

    await db.update(shops).set({ deletedAt: now, updatedAt: now }).where(eq(shops.ownerId, id));
    await db.update(ownerSessions).set({ revokedAt: now }).where(eq(ownerSessions.ownerId, id));
    await db
      .update(deviceNotificationTokens)
      .set({ tokenStatus: "revoked", updatedAt: now })
      .where(eq(deviceNotificationTokens.ownerId, id));

    await recordAdminAuditLog({
      adminUserId: admin.id,
      actorEmail: admin.email,
      actionType: "owner_account_deleted",
      targetType: "shop_owner",
      targetId: id,
      targetOwnerId: id,
      summary: `Soft-deleted owner account ${existing.ownerCode} (${existing.email || "no-email"})`,
      request,
    });

    return apiOk({ deleted: true, ownerId: id });
  } catch (error) {
    return handleApiError(error);
  }
}
