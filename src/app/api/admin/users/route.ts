import { eq, isNull } from "drizzle-orm";
import { getDb } from "@/server/db";
import { adminUsers, adminRoles } from "@/server/db/schema";
import { apiOk, ApiError, handleApiError, requireAdmin } from "@/server/auth/guards";
import { adminCreateUserSchema } from "@/server/validators/schemas";
import { hashPassword } from "@/server/auth/crypto";
import { recordAdminAuditLog } from "@/server/services/audit";

export async function GET(request: Request) {
  try {
    await requireAdmin(request, "admins.manage");
    const db = getDb();

    const users = await db
      .select({
        id: adminUsers.id,
        email: adminUsers.email,
        fullName: adminUsers.fullName,
        isActive: adminUsers.isActive,
        mfaEnabled: adminUsers.mfaEnabled,
        lastLoginAt: adminUsers.lastLoginAt,
        createdAt: adminUsers.createdAt,
        roleId: adminRoles.id,
        roleSlug: adminRoles.slug,
        roleName: adminRoles.name,
      })
      .from(adminUsers)
      .innerJoin(adminRoles, eq(adminUsers.roleId, adminRoles.id))
      .where(isNull(adminUsers.deletedAt));

    return apiOk({ users });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const admin = await requireAdmin(request, "admins.manage");
    const body = await request.json();
    const input = adminCreateUserSchema.parse(body);
    const db = getDb();
    const email = input.email.toLowerCase().trim();

    const [existing] = await db
      .select({ id: adminUsers.id })
      .from(adminUsers)
      .where(eq(adminUsers.email, email))
      .limit(1);

    if (existing) {
      throw new ApiError(409, "ADMIN_EXISTS", "An administrator with this email already exists");
    }

    const [role] = await db
      .select()
      .from(adminRoles)
      .where(eq(adminRoles.slug, input.roleSlug))
      .limit(1);

    if (!role) {
      throw new ApiError(404, "ROLE_NOT_FOUND", "Admin role not found");
    }

    const passwordHash = await hashPassword(input.password);
    const [created] = await db
      .insert(adminUsers)
      .values({
        email,
        fullName: input.fullName.trim(),
        passwordHash,
        roleId: role.id,
        isActive: true,
      })
      .returning({
        id: adminUsers.id,
        email: adminUsers.email,
        fullName: adminUsers.fullName,
        isActive: adminUsers.isActive,
        createdAt: adminUsers.createdAt,
      });

    await recordAdminAuditLog({
      adminUserId: admin.id,
      actorEmail: admin.email,
      actionType: "admin_user_created",
      targetType: "admin_user",
      targetId: created.id,
      summary: `Created administrator ${created.email} with role ${role.name}`,
      request,
    });

    return apiOk({ user: { ...created, roleSlug: role.slug, roleName: role.name } }, 201);
  } catch (error) {
    return handleApiError(error);
  }
}
