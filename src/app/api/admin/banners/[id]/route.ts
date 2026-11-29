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

    const [updated] = await db
      .update(promotionalBanners)
      .set({
        ...(input.title !== undefined ? { title: input.title.trim() } : {}),
        ...(input.subtitle !== undefined ? { subtitle: input.subtitle.trim() } : {}),
        ...(input.badgeText !== undefined ? { badgeText: input.badgeText.trim() } : {}),
        ...(input.imageUrl !== undefined ? { imageUrl: input.imageUrl.trim() } : {}),
        ...(input.ctaText !== undefined ? { ctaText: input.ctaText.trim() || "Explore" } : {}),
        ...(input.actionType !== undefined ? { actionType: input.actionType } : {}),
        ...(input.targetScreen !== undefined ? { targetScreen: input.targetScreen } : {}),
        ...(input.actionUrl !== undefined ? { actionUrl: input.actionUrl?.trim() || null } : {}),
        ...(input.couponCode !== undefined ? { couponCode: input.couponCode || null } : {}),
        ...(input.placement !== undefined ? { placement: input.placement } : {}),
        ...(input.targetAudience !== undefined ? { targetAudience: input.targetAudience } : {}),
        ...(input.accentColor !== undefined ? { accentColor: input.accentColor } : {}),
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
      summary: `Updated promotional banner "${updated.title}" (active: ${updated.isActive})`,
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
