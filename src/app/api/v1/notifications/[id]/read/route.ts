import { eq, and } from "drizzle-orm";
import { getDb } from "@/server/db";
import { notificationRecipients } from "@/server/db/schema";
import { apiOk, ApiError, handleApiError, requireOwner } from "@/server/auth/guards";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const owner = await requireOwner(request, { allowSuspended: true });
    const { id } = await context.params;
    const db = getDb();
    const now = new Date();

    const [updated] = await db
      .update(notificationRecipients)
      .set({ isRead: true, readAt: now })
      .where(
        and(
          eq(notificationRecipients.id, id),
          eq(notificationRecipients.ownerId, owner.id)
        )
      )
      .returning();

    if (!updated) {
      throw new ApiError(404, "NOTIFICATION_NOT_FOUND", "Notification record not found");
    }

    return apiOk({ id: updated.id, isRead: true, readAt: now.toISOString() });
  } catch (error) {
    return handleApiError(error);
  }
}
