import { and, eq, isNull } from "drizzle-orm";
import { getDb } from "@/server/db";
import { websiteAnnouncements } from "@/server/db/schema";
import { apiOk, ApiError, handleApiError, requireAdmin } from "@/server/auth/guards";
import { adminWebsiteAnnouncementUpdateSchema } from "@/server/validators/schemas";
import { recordAdminAuditLog } from "@/server/services/audit";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdmin(request, "notifications.send");
    const { id } = await context.params;
    const body = await request.json();
    const input = adminWebsiteAnnouncementUpdateSchema.parse(body);
    const db = getDb();

    const [existing] = await db
      .select()
      .from(websiteAnnouncements)
      .where(and(eq(websiteAnnouncements.id, id), isNull(websiteAnnouncements.deletedAt)))
      .limit(1);

    if (!existing) {
      throw new ApiError(404, "ANNOUNCEMENT_NOT_FOUND", "Website announcement not found");
    }

    if (input.showInPopup === true) {
      await db
        .update(websiteAnnouncements)
        .set({ showInPopup: false, updatedAt: new Date() })
        .where(eq(websiteAnnouncements.showInPopup, true));
    }

    const [updated] = await db
      .update(websiteAnnouncements)
      .set({
        ...input,
        updatedAt: new Date(),
      })
      .where(eq(websiteAnnouncements.id, id))
      .returning();

    await recordAdminAuditLog({
      adminUserId: admin.id,
      actorEmail: admin.email,
      actionType: "website_announcement_updated",
      targetType: "website_announcement",
      targetId: id,
      summary: `Updated website announcement "${updated.title}"`,
      details: input,
      request,
    });

    return apiOk({ announcement: updated });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdmin(request, "notifications.send");
    const { id } = await context.params;
    const db = getDb();

    const [deleted] = await db
      .update(websiteAnnouncements)
      .set({ deletedAt: new Date(), isPublished: false, showInPopup: false, updatedAt: new Date() })
      .where(and(eq(websiteAnnouncements.id, id), isNull(websiteAnnouncements.deletedAt)))
      .returning();

    if (!deleted) {
      throw new ApiError(404, "ANNOUNCEMENT_NOT_FOUND", "Website announcement not found");
    }

    await recordAdminAuditLog({
      adminUserId: admin.id,
      actorEmail: admin.email,
      actionType: "website_announcement_deleted",
      targetType: "website_announcement",
      targetId: id,
      summary: `Deleted website announcement "${deleted.title}"`,
      request,
    });

    return apiOk({ deleted: true, id });
  } catch (error) {
    return handleApiError(error);
  }
}
