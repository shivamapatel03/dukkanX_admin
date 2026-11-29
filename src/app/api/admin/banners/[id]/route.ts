import { eq, and, isNull } from "drizzle-orm";
import { getDb } from "@/server/db";
import { promotionalBanners } from "@/server/db/schema";
import { apiOk, ApiError, handleApiError, requireAdmin } from "@/server/auth/guards";
import { adminUpdateBannerSchema } from "@/server/validators/schemas";
import { recordAdminAuditLog } from "@/server/services/audit";
import { computeBannerLifecycleStatus, resolveBannerPublicImageUrl } from "@/server/services/banner.service";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdmin(request, "banners.write");
    const { id } = await context.params;
    const body = await request.json();
    const input = adminUpdateBannerSchema.parse(body);
    const db = getDb();
    const origin = process.env.NEXT_PUBLIC_APP_URL || new URL(request.url).origin;

    const [existing] = await db
      .select()
      .from(promotionalBanners)
      .where(and(eq(promotionalBanners.id, id), isNull(promotionalBanners.deletedAt)))
      .limit(1);

    if (!existing) {
      throw new ApiError(404, "BANNER_NOT_FOUND", "Promotional banner not found");
    }

    const nextType = input.bannerType ?? existing.bannerType;
    const nextActionType = input.actionType ?? existing.actionType;
    const nextActionUrl =
      input.actionUrl !== undefined ? input.actionUrl?.trim() || null : existing.actionUrl;
    const nextImageUrl =
      input.imageUrl !== undefined ? input.imageUrl.trim() : existing.imageUrl;

    if (nextType === "image_only" && !nextImageUrl) {
      throw new ApiError(400, "VALIDATION_ERROR", "Banner image is required for Image Banner mode");
    }
    if (nextActionType === "external_url" && !nextActionUrl) {
      throw new ApiError(400, "VALIDATION_ERROR", "Website redirect URL is required for external link banners");
    }

    const [updated] = await db
      .update(promotionalBanners)
      .set({
        ...(input.bannerType !== undefined ? { bannerType: input.bannerType } : {}),
        ...(input.title !== undefined ? { title: input.title.trim() || "Image Banner" } : {}),
        ...(input.subtitle !== undefined
          ? { subtitle: nextType === "text_card" ? input.subtitle.trim() : "" }
          : {}),
        ...(input.badgeText !== undefined
          ? { badgeText: nextType === "text_card" ? input.badgeText.trim() : "" }
          : {}),
        ...(input.imageUrl !== undefined
          ? { imageUrl: nextType === "image_only" ? input.imageUrl.trim() : "" }
          : {}),
        ...(input.ctaText !== undefined ? { ctaText: input.ctaText.trim() } : {}),
        ...(input.actionType !== undefined ? { actionType: input.actionType } : {}),
        ...(input.targetScreen !== undefined ? { targetScreen: input.targetScreen } : {}),
        ...(input.actionUrl !== undefined ? { actionUrl: nextActionUrl } : {}),
        ...(input.couponCode !== undefined ? { couponCode: input.couponCode || null } : {}),
        ...(input.placement !== undefined ? { placement: input.placement } : {}),
        ...(input.targetAudience !== undefined ? { targetAudience: input.targetAudience } : {}),
        ...(input.themePreset !== undefined ? { themePreset: input.themePreset } : {}),
        ...(input.backgroundColor !== undefined ? { backgroundColor: input.backgroundColor } : {}),
        ...(input.accentColor !== undefined ? { accentColor: input.accentColor } : {}),
        ...(input.titleColor !== undefined ? { titleColor: input.titleColor } : {}),
        ...(input.subtitleColor !== undefined ? { subtitleColor: input.subtitleColor } : {}),
        ...(input.ctaBgColor !== undefined ? { ctaBgColor: input.ctaBgColor } : {}),
        ...(input.ctaTextColor !== undefined ? { ctaTextColor: input.ctaTextColor } : {}),
        ...(input.textAlign !== undefined ? { textAlign: input.textAlign } : {}),
        ...(input.sortOrder !== undefined ? { sortOrder: input.sortOrder } : {}),
        ...(input.startDate !== undefined ? { startDate: new Date(input.startDate) } : {}),
        ...(input.expiryDate !== undefined
          ? { expiryDate: input.expiryDate ? new Date(input.expiryDate) : null }
          : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        updatedAt: new Date(),
      })
      .where(eq(promotionalBanners.id, id))
      .returning();

    await recordAdminAuditLog({
      adminUserId: admin.id,
      actorEmail: admin.email,
      actionType: "promotional_banner_updated",
      targetType: "promotional_banner",
      targetId: id,
      summary: `Updated ${updated.bannerType} promotional banner "${updated.title}" (active: ${updated.isActive})`,
      request,
    });

    return apiOk({
      banner: {
        ...updated,
        effectiveStatus: computeBannerLifecycleStatus(updated),
        androidImageUrl: resolveBannerPublicImageUrl(updated, origin),
        isUploadedImage: updated.imageUrl.startsWith("data:"),
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdmin(request, "banners.write");
    const { id } = await context.params;
    const db = getDb();
    const now = new Date();

    const [existing] = await db
      .select()
      .from(promotionalBanners)
      .where(and(eq(promotionalBanners.id, id), isNull(promotionalBanners.deletedAt)))
      .limit(1);

    if (!existing) {
      throw new ApiError(404, "BANNER_NOT_FOUND", "Promotional banner not found");
    }

    await db
      .update(promotionalBanners)
      .set({ isActive: false, deletedAt: now, updatedAt: now })
      .where(eq(promotionalBanners.id, id));

    await recordAdminAuditLog({
      adminUserId: admin.id,
      actorEmail: admin.email,
      actionType: "promotional_banner_deleted",
      targetType: "promotional_banner",
      targetId: id,
      summary: `Deleted promotional banner "${existing.title}"`,
      request,
    });

    return apiOk({ deleted: true, id });
  } catch (error) {
    return handleApiError(error);
  }
}
