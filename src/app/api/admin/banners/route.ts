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

    const [banner] = await db
      .insert(promotionalBanners)
      .values({
        title: input.title.trim(),
        subtitle: input.subtitle.trim(),
        badgeText: input.badgeText.trim(),
        imageUrl: input.imageUrl.trim(),
        ctaText: input.ctaText.trim() || "Explore",
        actionType: input.actionType,
        targetScreen: input.targetScreen,
        actionUrl: input.actionUrl?.trim() || null,
        couponCode: input.couponCode || null,
        placement: input.placement,
        targetAudience: input.targetAudience,
        accentColor: input.accentColor,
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
      summary: `Created promotional banner "${banner.title}" (${banner.placement}, audience: ${banner.targetAudience})`,
      details: {
        placement: banner.placement,
        targetAudience: banner.targetAudience,
        actionType: banner.actionType,
        targetScreen: banner.targetScreen,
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
