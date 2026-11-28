import { eq } from "drizzle-orm";
import { getDb } from "@/server/db";
import { ownerInternalNotes, shopOwners } from "@/server/db/schema";
import { apiOk, ApiError, handleApiError, requireAdmin } from "@/server/auth/guards";
import { adminOwnerNoteSchema } from "@/server/validators/schemas";
import { recordAdminAuditLog } from "@/server/services/audit";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdmin(request, "owners.write");
    const { id } = await context.params;
    const body = await request.json();
    const input = adminOwnerNoteSchema.parse(body);
    const db = getDb();

    const [owner] = await db.select().from(shopOwners).where(eq(shopOwners.id, id)).limit(1);
    if (!owner) {
      throw new ApiError(404, "OWNER_NOT_FOUND", "Owner not found");
    }

    const [note] = await db
      .insert(ownerInternalNotes)
      .values({
        ownerId: id,
        adminUserId: admin.id,
        note: input.note.trim(),
      })
      .returning();

    await recordAdminAuditLog({
      adminUserId: admin.id,
      actorEmail: admin.email,
      actionType: "owner_note_added",
      targetType: "shop_owner",
      targetId: id,
      targetOwnerId: id,
      summary: `Added internal admin note on ${owner.ownerCode}`,
      request,
    });

    return apiOk({ note }, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
