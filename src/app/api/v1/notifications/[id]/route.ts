import { eq, and } from "drizzle-orm";
import { getDb } from "@/server/db";
import { notificationRecipients } from "@/server/db/schema";
import { apiOk, ApiError, handleApiError, requireOwner } from "@/server/auth/guards";

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const owner = await requireOwner(request, { allowSuspended: true });
    const { id } = await context.params;
    const db = getDb();

    const [deleted] = await db
      .delete(notificationRecipients)
      .where(
        and(
          eq(notificationRecipients.id, id),
          eq(notificationRecipients.ownerId, owner.id)
        )
      )
      .returning({ id: notificationRecipients.id });

    if (!deleted) {
      throw new ApiError(404, "NOTIFICATION_NOT_FOUND", "Notification record not found");
    }

    return apiOk({ id: deleted.id, deleted: true });
  } catch (error) {
    return handleApiError(error);
  }
}
