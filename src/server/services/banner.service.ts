import { and, asc, desc, eq, isNull, lte, or, gt } from "drizzle-orm";
import { getDb } from "@/server/db";
import { promotionalBanners } from "@/server/db/schema";
import { getAuthoritativeOwnerSubscription } from "./subscription.service";

export function resolveBannerPublicImageUrl(
  banner: { id: string; bannerType?: string; imageUrl: string; updatedAt: Date },
  origin: string
): string | null {
  if (banner.bannerType === "text_card" || !banner.imageUrl.trim()) {
    return null;
  }
  if (banner.imageUrl.startsWith("data:")) {
    const cleanOrigin = origin.replace(/\/$/, "");
    return `${cleanOrigin}/api/v1/banners/${banner.id}/image?v=${banner.updatedAt.getTime()}`;
  }
  return banner.imageUrl;
}

export function computeBannerLifecycleStatus(banner: {
  isActive: boolean;
  startDate: Date;
  expiryDate: Date | null;
}): "active" | "scheduled" | "expired" | "paused" {
  if (!banner.isActive) return "paused";
  const now = Date.now();
  if (banner.startDate.getTime() > now) return "scheduled";
  if (banner.expiryDate && banner.expiryDate.getTime() <= now) return "expired";
  return "active";
}

function matchesBannerAudience(
  targetAudience: string,
  sub: Awaited<ReturnType<typeof getAuthoritativeOwnerSubscription>> | null
): boolean {
  if (targetAudience === "all_owners") return true;
  if (!sub) return targetAudience === "expired_subscribers";

  if (targetAudience === "free_trial") {
    return sub.status === "free_trial";
  }
  if (targetAudience === "active_subscribers") {
    return sub.status === "active" || sub.status === "expiring_soon";
  }
  if (targetAudience === "expired_subscribers") {
    return sub.status === "expired" || sub.status === "cancelled";
  }
  if (targetAudience === "monthly_users") {
    return (
      (sub.plan?.billingCycle === "monthly" || sub.plan?.code === "monthly") &&
      (sub.status === "active" || sub.status === "expiring_soon")
    );
  }
  if (targetAudience === "yearly_users") {
    return (
      (sub.plan?.billingCycle === "yearly" || sub.plan?.code === "yearly") &&
      (sub.status === "active" || sub.status === "expiring_soon")
    );
  }
  return true;
}

export async function getActiveDashboardBanners(params: {
  placement?: string | null;
  ownerId?: string | null;
  origin: string;
}) {
  const db = getDb();
  const now = new Date();
  const placement = params.placement?.trim() || "";

  const rows = await db
    .select()
    .from(promotionalBanners)
    .where(
      and(
        isNull(promotionalBanners.deletedAt),
        eq(promotionalBanners.isActive, true),
        lte(promotionalBanners.startDate, now),
        or(isNull(promotionalBanners.expiryDate), gt(promotionalBanners.expiryDate, now))
      )
    )
    .orderBy(asc(promotionalBanners.sortOrder), desc(promotionalBanners.createdAt));

  const sub = params.ownerId
    ? await getAuthoritativeOwnerSubscription(params.ownerId).catch(() => null)
    : null;

  return rows
    .filter((b) => {
      if (placement && placement !== "all" && b.placement !== "all" && b.placement !== placement) {
        return false;
      }
      if (!params.ownerId) {
        return b.targetAudience === "all_owners";
      }
      return matchesBannerAudience(b.targetAudience, sub);
    })
    .map((b) => ({
      id: b.id,
      bannerType: b.bannerType,
      title: b.bannerType === "text_card" ? b.title : "",
      subtitle: b.bannerType === "text_card" ? b.subtitle : "",
      badgeText: b.bannerType === "text_card" ? b.badgeText : "",
      imageUrl: resolveBannerPublicImageUrl(b, params.origin),
      ctaText: b.ctaText,
      actionType: b.actionType,
      targetScreen: b.targetScreen,
      actionUrl: b.actionUrl,
      couponCode: b.couponCode,
      placement: b.placement,
      targetAudience: b.targetAudience,
      themePreset: b.themePreset,
      backgroundColor: b.backgroundColor,
      accentColor: b.accentColor,
      titleColor: b.titleColor,
      subtitleColor: b.subtitleColor,
      ctaBgColor: b.ctaBgColor,
      ctaTextColor: b.ctaTextColor,
      textAlign: b.textAlign,
      sortOrder: b.sortOrder,
      startDate: b.startDate.toISOString(),
      expiryDate: b.expiryDate ? b.expiryDate.toISOString() : null,
    }));
}
