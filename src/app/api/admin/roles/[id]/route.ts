import { z } from "zod";
import { eq } from "drizzle-orm";
import { getDb } from "@/server/db";
import { adminRoles, adminPermissions } from "@/server/db/schema";
import { apiOk, ApiError, handleApiError, requireAdmin } from "@/server/auth/guards";
import { ALL_PERMISSIONS } from "@/server/auth/permissions";
import { recordAdminAuditLog } from "@/server/services/audit";

const updateRolePermsSchema = z.object({
  permissions: z.array(z.enum(ALL_PERMISSIONS)),
});

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAdmin(request, "admins.manage");
    const { id } = await context.params;
    const body = await request.json();
    const input = updateRolePermsSchema.parse(body);
    const db = getDb();

    const [role] = await db.select().from(adminRoles).where(eq(adminRoles.id, id)).limit(1);
    if (!role) {
      throw new ApiError(404, "ROLE_NOT_FOUND", "Admin role not found");
    }

    if (role.slug === "super_admin") {
      throw new ApiError(400, "CANNOT_MODIFY_SUPER_ADMIN", "Super Admin always holds all permissions");
    }

    await db.delete(adminPermissions).where(eq(adminPermissions.roleId, id));
    for (const perm of input.permissions) {
      await db.insert(adminPermissions).values({ roleId: id, permission: perm });
    }

    await recordAdminAuditLog({
      adminUserId: admin.id,
      actorEmail: admin.email,
      actionType: "admin_role_permissions_updated",
      targetType: "admin_role",
      targetId: id,
      summary: `Updated permissions for role ${role.name}`,
      details: { permissions: input.permissions },
      request,
    });

    return apiOk({ roleId: id, permissions: input.permissions });
  } catch (error) {
    return handleApiError(error);
  }
}
