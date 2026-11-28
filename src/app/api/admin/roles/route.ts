import { getDb } from "@/server/db";
import { adminRoles, adminPermissions } from "@/server/db/schema";
import { apiOk, handleApiError, requireAdmin } from "@/server/auth/guards";
import { ALL_PERMISSIONS } from "@/server/auth/permissions";

export async function GET(request: Request) {
  try {
    await requireAdmin(request, "admins.manage");
    const db = getDb();

    const roles = await db.select().from(adminRoles);
    const perms = await db.select().from(adminPermissions);

    const mapped = roles.map((r) => ({
      ...r,
      permissions: perms.filter((p) => p.roleId === r.id).map((p) => p.permission),
    }));

    return apiOk({ roles: mapped, allPermissions: ALL_PERMISSIONS });
  } catch (error) {
    return handleApiError(error);
  }
}
