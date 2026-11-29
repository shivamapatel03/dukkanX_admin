import { asc, desc, isNull } from "drizzle-orm";
import { getDb } from "@/server/db";
import { promotionalBanners } from "@/server/db/schema";
import { apiOk, handleApiError, requireAdmin } from "@/server/auth/guards";
import { adminBannerSchema } from "@/server/validators/schemas";
import { recordAdminAuditLog } from "@/server/services/audit";
import { computeBannerLifecycleStatus, resolveBannerPublicImageUrl } from "@/server/services/banner.service";

export async function GET(request: Request) {
  try {
    await requireAdmin(request, "banners.read");
    const db = getDb();
    const origin = process.env.NEXT_PUBLIC_APP_URL || new URL(request.url).origin;

    const rows = await db
      .select()
      .from(promotionalBanners)
      .where(isNull(promotionalBanners.deletedAt))
      .orderBy(asc(promotionalBanners.sortOrder), desc(promotionalBanners.createdAt));

    const items = rows.map((b) => ({
      ...b,
      effectiveStatus: computeBannerLifecycleStatus(b),
      androidImageUrl: resolveBannerPublicImageUrl(b, origin),
      isUploadedImage: b.imageUrl.startsWith("data:"),
    }));

    return apiOk({ items });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const admin = await requireAdmin(request, "banners.write");
    const body = await request.json();
    const input = adminBannerSchema.parse(body);
    const db = getDb();
    const origin = process.env.NEXT_PUBLIC_APP_URL || new URL(request.url).origin;

    const cleanTitle = input.title.trim() || (input.bannerType === "image_only" ? "Image Banner" : "");

    const [banner] = await db
      .insert(promotionalBanners)
      .values({
        bannerType: input.bannerType,
        title: cleanTitle,
        subtitle: input.bannerType === "text_card" ? input.subtitle.trim() : "",
        badgeText: input.bannerType === "text_card" ? input.badgeText.trim() : "",
        imageUrl: input.bannerType === "image_only" ? input.imageUrl.trim() : "",
        ctaText: input.ctaText.trim(),
        actionType: input.actionType,
        targetScreen: input.targetScreen,
        actionUrl: input.actionUrl?.trim() || null,
        couponCode: input.couponCode || null,
        placement: input.placement,
        targetAudience: input.targetAudience,
        themePreset: input.themePreset,
        backgroundColor: input.backgroundColor,
        accentColor: input.accentColor,
        titleColor: input.titleColor,
        subtitleColor: input.subtitleColor,
        ctaBgColor: input.ctaBgColor,
        ctaTextColor: input.ctaTextColor,
        textAlign: input.textAlign,
        sortOrder: input.sortOrder,
        startDate: input.startDate ? new Date(input.startDate) : new Date(),
        expiryDate: input.expiryDate ? new Date(input.expiryDate) : null,
        isActive: input.isActive,
        createdByAdminId: admin.id,
      })
      .returning();

    await recordAdminAuditLog({
      adminUserId: admin.id,
      actorEmail: admin.email,
      actionType: "promotional_banner_created",
      targetType: "promotional_banner",
      targetId: banner.id,
      summary: `Created ${banner.bannerType} promotional banner "${banner.title}" (${banner.placement}, theme: ${banner.themePreset})`,
      details: {
        bannerType: banner.bannerType,
        placement: banner.placement,
        targetAudience: banner.targetAudience,
        actionType: banner.actionType,
        themePreset: banner.themePreset,
      },
      request,
    });

    return apiOk(
      {
        banner: {
          ...banner,
          effectiveStatus: computeBannerLifecycleStatus(banner),
          androidImageUrl: resolveBannerPublicImageUrl(banner, origin),
          isUploadedImage: banner.imageUrl.startsWith("data:"),
        },
      },
      201
    );
  } catch (error) {
    return handleApiError(error);
  }
}
