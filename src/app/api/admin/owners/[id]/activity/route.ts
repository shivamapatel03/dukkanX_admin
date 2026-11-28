import { eq, desc } from "drizzle-orm";
import { getDb } from "@/server/db";
import { ownerActivityEvents } from "@/server/db/schema";
import { apiOk, handleApiError, requireAdmin } from "@/server/auth/guards";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdmin(request, "owners.read");
    const { id } = await context.params;
    const db = getDb();

    const events = await db
      .select()
      .from(ownerActivityEvents)
      .where(eq(ownerActivityEvents.ownerId, id))
      .orderBy(desc(ownerActivityEvents.createdAt))
      .limit(100);

    return apiOk({ events });
  } catch (error) {
    return handleApiError(error);
  }
}
