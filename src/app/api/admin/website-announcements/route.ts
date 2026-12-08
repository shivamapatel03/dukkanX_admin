import { asc, desc, eq, isNull } from "drizzle-orm";
import { getDb } from "@/server/db";
import { websiteAnnouncements } from "@/server/db/schema";
import { apiOk, handleApiError, requireAdmin } from "@/server/auth/guards";
import { adminWebsiteAnnouncementCreateSchema } from "@/server/validators/schemas";
import { recordAdminAuditLog } from "@/server/services/audit";
import { getOrCreateWebsiteAnnouncementSettings } from "@/server/services/website-announcement.service";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    await requireAdmin(request, "notifications.read");
    const db = getDb();

    const [settings, items] = await Promise.all([
      getOrCreateWebsiteAnnouncementSettings(),
      db
        .select()
        .from(websiteAnnouncements)
        .where(isNull(websiteAnnouncements.deletedAt))
        .orderBy(
          desc(websiteAnnouncements.isPinned),
          asc(websiteAnnouncements.sortOrder),
          desc(websiteAnnouncements.publishedAt)
        ),
    ]);

    return apiOk({ settings, items });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const admin = await requireAdmin(request, "notifications.send");
    const body = await request.json();
    const input = adminWebsiteAnnouncementCreateSchema.parse(body);
    const db = getDb();

    if (input.showInPopup) {
      await db
        .update(websiteAnnouncements)
        .set({ showInPopup: false, updatedAt: new Date() })
        .where(eq(websiteAnnouncements.showInPopup, true));
    }

    const [announcement] = await db
      .insert(websiteAnnouncements)
      .values({
        badge: input.badge,
        version: input.version,
        title: input.title,
        summary: input.summary,
        actionLabel: input.actionLabel,
        actionUrl: input.actionUrl,
        isPinned: input.isPinned,
        showInPopup: input.showInPopup,
        isPublished: input.isPublished,
        sortOrder: input.sortOrder,
        publishedAt: new Date(),
        createdByAdminId: admin.id,
      })
      .returning();

    await recordAdminAuditLog({
      adminUserId: admin.id,
      actorEmail: admin.email,
      actionType: "website_announcement_created",
      targetType: "website_announcement",
      targetId: announcement.id,
      summary: `Created website announcement "${announcement.title}"`,
      details: {
        badge: announcement.badge,
        version: announcement.version,
        isPublished: announcement.isPublished,
        showInPopup: announcement.showInPopup,
      },
      request,
    });

    return apiOk({ announcement }, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
