import { eq, and, isNull } from "drizzle-orm";
import { getDb } from "@/server/db";
import { adminUsers, adminRoles } from "@/server/db/schema";
import { apiOk, ApiError, handleApiError, requireAdmin } from "@/server/auth/guards";
import { adminUpdateUserSchema } from "@/server/validators/schemas";
import { recordAdminAuditLog } from "@/server/services/audit";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdmin(request, "admins.manage");
    const { id } = await context.params;
    const body = await request.json();
    const input = adminUpdateUserSchema.parse(body);
    const db = getDb();

    const [target] = await db
      .select()
      .from(adminUsers)
      .where(and(eq(adminUsers.id, id), isNull(adminUsers.deletedAt)))
      .limit(1);

    if (!target) {
      throw new ApiError(404, "ADMIN_NOT_FOUND", "Administrator user not found");
    }

    if (id === admin.id && input.isActive === false) {
      throw new ApiError(400, "CANNOT_DISABLE_SELF", "You cannot disable your own active Super Admin account");
    }

    let roleId = target.roleId;
    if (input.roleSlug) {
      const [role] = await db
        .select()
        .from(adminRoles)
        .where(eq(adminRoles.slug, input.roleSlug))
        .limit(1);
      if (!role) throw new ApiError(404, "ROLE_NOT_FOUND", "Target role not found");
      roleId = role.id;
    }

    const [updated] = await db
      .update(adminUsers)
      .set({
        ...(input.fullName ? { fullName: input.fullName.trim() } : {}),
        roleId,
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        updatedAt: new Date(),
      })
      .where(eq(adminUsers.id, id))
      .returning({
        id: adminUsers.id,
        email: adminUsers.email,
        fullName: adminUsers.fullName,
        isActive: adminUsers.isActive,
        roleId: adminUsers.roleId,
      });

    await recordAdminAuditLog({
      adminUserId: admin.id,
      actorEmail: admin.email,
      actionType: "admin_permissions_changed",
      targetType: "admin_user",
      targetId: id,
      summary: `Updated administrator ${updated.email} (active: ${updated.isActive})`,
      details: input,
      request,
    });

    return apiOk({ user: updated });
  } catch (error) {
    return handleApiError(error);
  }
}
