import { eq, and, inArray, isNull, desc, lt, or, sql } from "drizzle-orm";
import { getDb } from "@/server/db";
import {
  shopOwners,
  subscriptions,
  subscriptionPlans,
  ownerDevices,
  deviceNotificationTokens,
  notificationCampaigns,
  notificationRecipients,
} from "@/server/db/schema";
import { sendFcmMulticast } from "@/server/integrations/fcm";
import { sendTransactionalEmail } from "@/server/integrations/email";

export type AudienceType =
  | "individual"
  | "all_owners"
  | "active_subscribers"
  | "expired_subscribers"
  | "monthly_users"
  | "yearly_users"
  | "trial_users"
  | "inactive_users"
  | "custom";

export type NotificationChannels = "push" | "email" | "both";

function normalizeMobileVariants(raw: string): string[] {
  const cleaned = raw.replace(/[\s()-]/g, "").trim();
  if (!cleaned) return [];
  const digits = cleaned.replace(/^\+/, "");
  const variants = new Set<string>([cleaned, digits]);
  if (digits.length === 10) {
    variants.add(`+91${digits}`);
  } else if (digits.length === 12 && digits.startsWith("91")) {
    variants.add(digits.slice(2));
    variants.add(`+${digits}`);
  }
  return Array.from(variants);
}

export async function resolveAudienceOwnerIds(
  audienceType: AudienceType,
  explicitOwnerIds: string[] = [],
  targetEmails: string[] = [],
  targetMobiles: string[] = []
): Promise<string[]> {
  const db = getDb();
  const matchedIds = new Set<string>();

  if (audienceType === "individual" || audienceType === "custom") {
    if (explicitOwnerIds.length > 0) {
      const rows = await db
        .select({ id: shopOwners.id })
        .from(shopOwners)
        .where(and(inArray(shopOwners.id, explicitOwnerIds), isNull(shopOwners.deletedAt)));
      for (const r of rows) matchedIds.add(r.id);
    }
  } else if (audienceType === "all_owners") {
    const rows = await db
      .select({ id: shopOwners.id })
      .from(shopOwners)
      .where(and(isNull(shopOwners.deletedAt), eq(shopOwners.accountStatus, "active")));
    for (const r of rows) matchedIds.add(r.id);
  } else if (audienceType === "inactive_users") {
    const fourteenDaysAgo = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000);
    const rows = await db
      .select({ id: shopOwners.id })
      .from(shopOwners)
      .where(
        and(
          isNull(shopOwners.deletedAt),
          sql`(${shopOwners.lastActiveAt} IS NULL OR ${shopOwners.lastActiveAt} < ${fourteenDaysAgo})`
        )
      );
    for (const r of rows) matchedIds.add(r.id);
  } else {
    const latestSubs = await db
      .select({
        ownerId: subscriptions.ownerId,
        status: subscriptions.status,
        planCode: subscriptionPlans.code,
        billingCycle: subscriptionPlans.billingCycle,
        createdAt: subscriptions.createdAt,
      })
      .from(subscriptions)
      .innerJoin(subscriptionPlans, eq(subscriptions.planId, subscriptionPlans.id))
      .innerJoin(shopOwners, eq(subscriptions.ownerId, shopOwners.id))
      .where(isNull(shopOwners.deletedAt))
      .orderBy(desc(subscriptions.createdAt));

    const latestByOwner = new Map<
      string,
      { status: string; planCode: string; billingCycle: string }
    >();
    for (const row of latestSubs) {
      if (!latestByOwner.has(row.ownerId)) {
        latestByOwner.set(row.ownerId, {
          status: row.status,
          planCode: row.planCode,
          billingCycle: row.billingCycle,
        });
      }
    }

    for (const [ownerId, sub] of latestByOwner.entries()) {
      if (
        audienceType === "active_subscribers" &&
        (sub.status === "active" || sub.status === "expiring_soon")
      ) {
        matchedIds.add(ownerId);
      } else if (audienceType === "expired_subscribers" && sub.status === "expired") {
        matchedIds.add(ownerId);
      } else if (audienceType === "trial_users" && sub.status === "free_trial") {
        matchedIds.add(ownerId);
      } else if (
        audienceType === "monthly_users" &&
        sub.billingCycle === "monthly" &&
        (sub.status === "active" || sub.status === "expiring_soon")
      ) {
        matchedIds.add(ownerId);
      } else if (
        audienceType === "yearly_users" &&
        sub.billingCycle === "yearly" &&
        (sub.status === "active" || sub.status === "expiring_soon")
      ) {
        matchedIds.add(ownerId);
      }
    }
  }

  // Also resolve any owners matched by direct mobile numbers or emails
  const normalizedEmails = targetEmails.map((e) => e.toLowerCase().trim()).filter(Boolean);
  const mobileVariants = targetMobiles.flatMap(normalizeMobileVariants);

  if (normalizedEmails.length > 0 || mobileVariants.length > 0) {
    const contactConditions = [];
    if (normalizedEmails.length > 0) {
      contactConditions.push(inArray(shopOwners.email, normalizedEmails));
    }
    if (mobileVariants.length > 0) {
      contactConditions.push(inArray(shopOwners.fullMobile, mobileVariants));
      contactConditions.push(inArray(shopOwners.mobileNumber, mobileVariants));
    }
    const contactMatches = await db
      .select({ id: shopOwners.id })
      .from(shopOwners)
      .where(and(isNull(shopOwners.deletedAt), or(...contactConditions)!));
    for (const m of contactMatches) matchedIds.add(m.id);
  }

  return Array.from(matchedIds);
}

export async function resolveRecipientEmails(
  ownerIds: string[],
  directEmails: string[] = []
): Promise<string[]> {
  const emailSet = new Set<string>(
    directEmails.map((e) => e.toLowerCase().trim()).filter(Boolean)
  );

  if (ownerIds.length > 0) {
    const db = getDb();
    const rows = await db
      .select({ email: shopOwners.email })
      .from(shopOwners)
      .where(inArray(shopOwners.id, ownerIds));
    for (const r of rows) {
      if (r.email && r.email.trim()) {
        emailSet.add(r.email.toLowerCase().trim());
      }
    }
  }

  return Array.from(emailSet);
}

export async function previewNotificationAudience(
  audienceType: AudienceType,
  explicitOwnerIds: string[] = [],
  targetEmails: string[] = [],
  targetMobiles: string[] = [],
  channels: NotificationChannels = "both"
) {
  const db = getDb();
  const ownerIds = await resolveAudienceOwnerIds(
    audienceType,
    explicitOwnerIds,
    targetEmails,
    targetMobiles
  );
  const resolvedEmails = await resolveRecipientEmails(ownerIds, targetEmails);

  const owners =
    ownerIds.length > 0
      ? await db
          .select({
            id: shopOwners.id,
            ownerCode: shopOwners.ownerCode,
            fullName: shopOwners.fullName,
            fullMobile: shopOwners.fullMobile,
            email: shopOwners.email,
          })
          .from(shopOwners)
          .where(inArray(shopOwners.id, ownerIds))
          .limit(10)
      : [];

  const tokens =
    ownerIds.length > 0
      ? await db
          .select({ id: deviceNotificationTokens.id })
          .from(deviceNotificationTokens)
          .where(
            and(
              inArray(deviceNotificationTokens.ownerId, ownerIds),
              eq(deviceNotificationTokens.tokenStatus, "active")
            )
          )
      : [];

  return {
    channels,
    recipientOwnerCount: ownerIds.length,
    activeDeviceTokenCount: tokens.length,
    targetEmailCount: resolvedEmails.length,
    sampleOwners: owners,
    sampleEmails: resolvedEmails.slice(0, 10),
  };
}

export async function dispatchNotificationCampaign(campaignId: string) {
  const db = getDb();
  const now = new Date();

  const [campaign] = await db
    .select()
    .from(notificationCampaigns)
    .where(eq(notificationCampaigns.id, campaignId))
    .limit(1);

  if (!campaign) {
    throw new Error("Notification campaign not found");
  }

  await db
    .update(notificationCampaigns)
    .set({ status: "sending", updatedAt: now })
    .where(eq(notificationCampaigns.id, campaignId));

  const channels = (campaign.channels || "push") as NotificationChannels;
  const ownerIds = await resolveAudienceOwnerIds(
    campaign.audienceType as AudienceType,
    campaign.targetOwnerIds,
    campaign.targetEmails,
    campaign.targetMobiles
  );
  const resolvedEmails = await resolveRecipientEmails(ownerIds, campaign.targetEmails);

  let sentCount = 0;
  let failedCount = 0;
  let emailSentCount = 0;
  let emailFailedCount = 0;

  // 1. Push + In-App Delivery
  if ((channels === "push" || channels === "both") && ownerIds.length > 0) {
    const activeTokens = await db
      .select({
        tokenId: deviceNotificationTokens.id,
        deviceId: deviceNotificationTokens.deviceId,
        ownerId: deviceNotificationTokens.ownerId,
        fcmToken: deviceNotificationTokens.fcmToken,
      })
      .from(deviceNotificationTokens)
      .innerJoin(ownerDevices, eq(deviceNotificationTokens.deviceId, ownerDevices.id))
      .where(
        and(
          inArray(deviceNotificationTokens.ownerId, ownerIds),
          eq(deviceNotificationTokens.tokenStatus, "active"),
          isNull(ownerDevices.deletedAt),
          eq(ownerDevices.isActive, true)
        )
      );

    const tokenStrings = activeTokens.map((t) => t.fcmToken);
    const fcmResult = await sendFcmMulticast({
      tokens: tokenStrings,
      title: campaign.title,
      body: campaign.message,
      imageUrl: campaign.imageUrl,
      data: {
        campaignId: campaign.id,
        category: campaign.category,
        targetScreen: campaign.targetScreen,
      },
    });

    const resultByToken = new Map<string, (typeof fcmResult.results)[number]>();
    for (const r of fcmResult.results) {
      resultByToken.set(r.token, r);
    }

    const ownersWithDevices = new Set<string>();

    for (const tokenRow of activeTokens) {
      ownersWithDevices.add(tokenRow.ownerId);
      const res = resultByToken.get(tokenRow.fcmToken);
      const isSuccess = Boolean(res?.success);

      if (isSuccess) sentCount += 1;
      else failedCount += 1;

      await db.insert(notificationRecipients).values({
        campaignId: campaign.id,
        ownerId: tokenRow.ownerId,
        deviceId: tokenRow.deviceId,
        deliveryStatus: isSuccess ? "sent" : "failed",
        fcmMessageId: res?.messageId ?? null,
        errorMessage: res?.errorMessage ?? null,
        sentAt: isSuccess ? now : null,
      });

      if (res?.isUnregisteredToken) {
        await db
          .update(deviceNotificationTokens)
          .set({
            tokenStatus: "invalid",
            lastDeliveryError: res.errorMessage ?? "Unregistered FCM token",
            updatedAt: now,
          })
          .where(eq(deviceNotificationTokens.id, tokenRow.tokenId));
      }
    }

    // Ensure owners without registered FCM tokens still receive the in-app notification inbox item
    for (const ownerId of ownerIds) {
      if (!ownersWithDevices.has(ownerId)) {
        await db.insert(notificationRecipients).values({
          campaignId: campaign.id,
          ownerId,
          deviceId: null,
          deliveryStatus: "sent",
          errorMessage: "In-app notification only (no active FCM token registered)",
          sentAt: now,
        });
        sentCount += 1;
      }
    }
  }

  // 2. Email Delivery (SMTP / Dev Console)
  if ((channels === "email" || channels === "both") && resolvedEmails.length > 0) {
    for (const recipientEmail of resolvedEmails) {
      try {
        const res = await sendTransactionalEmail({
          to: recipientEmail,
          subject: campaign.title,
          purpose: `campaign_${campaign.category}`,
          adminUserId: campaign.createdByAdminId,
          text: `${campaign.title}\n\n${campaign.message}\n\n— DukaanX Platform Team`,
          html: `<div style="font-family:Inter,Arial,sans-serif;background:#050900;color:#ffffff;padding:24px;border-radius:12px;border:1px solid #303030;">
            <div style="font-size:12px;font-weight:700;color:#A3F45B;text-transform:uppercase;letter-spacing:1px;">DukaanX Notification</div>
            <h2 style="margin:8px 0 12px;font-size:18px;color:#ffffff;">${campaign.title}</h2>
            <p style="color:#d4d4d4;font-size:14px;line-height:1.5;white-space:pre-line;">${campaign.message}</p>
            ${campaign.imageUrl ? `<img src="${campaign.imageUrl}" alt="" style="max-width:100%;border-radius:8px;margin-top:12px;" />` : ""}
            <div style="margin-top:18px;padding-top:12px;border-top:1px solid #303030;font-size:11px;color:#A5A5A5;">Sent by DukaanX Super Admin · Category: ${campaign.category.replace(/_/g, " ")}</div>
          </div>`,
        });

        if (res.sent) emailSentCount += 1;
        else emailFailedCount += 1;
      } catch {
        emailFailedCount += 1;
      }
    }
  }

  const totalTargeted = Math.max(ownerIds.length, resolvedEmails.length);

  const [finalCampaign] = await db
    .update(notificationCampaigns)
    .set({
      status: "sent",
      totalRecipients: totalTargeted,
      sentCount,
      failedCount,
      emailSentCount,
      emailFailedCount,
      sentAt: now,
      updatedAt: now,
    })
    .where(eq(notificationCampaigns.id, campaignId))
    .returning();

  return finalCampaign;
}

export async function processDueScheduledCampaigns() {
  const db = getDb();
  const now = new Date();

  const dueCampaigns = await db
    .select({ id: notificationCampaigns.id })
    .from(notificationCampaigns)
    .where(
      and(
        eq(notificationCampaigns.status, "scheduled"),
        lt(notificationCampaigns.scheduledFor, now)
      )
    );

  const dispatched: string[] = [];
  for (const c of dueCampaigns) {
    await dispatchNotificationCampaign(c.id);
    dispatched.push(c.id);
  }
  return { dispatchedCount: dispatched.length, campaignIds: dispatched };
}
