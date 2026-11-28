import { eq } from "drizzle-orm";
import { getDb } from "@/server/db";
import { adminUsers } from "@/server/db/schema";
import { adminChangePasswordSchema } from "@/server/validators/schemas";
import { apiOk, ApiError, handleApiError, requireAdmin } from "@/server/auth/guards";
import { hashPassword, verifyPassword } from "@/server/auth/crypto";
import { recordAdminAuditLog } from "@/server/services/audit";

export async function POST(request: Request) {
  try {
    const admin = await requireAdmin(request);
    const body = await request.json();
    const input = adminChangePasswordSchema.parse(body);
    const db = getDb();

    const [user] = await db
      .select()
      .from(adminUsers)
      .where(eq(adminUsers.id, admin.id))
      .limit(1);

    if (!user || !(await verifyPassword(input.currentPassword, user.passwordHash))) {
      throw new ApiError(400, "INVALID_PASSWORD", "Current password is incorrect");
    }

    const newHash = await hashPassword(input.newPassword);
    await db
      .update(adminUsers)
      .set({ passwordHash: newHash, updatedAt: new Date() })
      .where(eq(adminUsers.id, admin.id));

    await recordAdminAuditLog({
      adminUserId: admin.id,
      actorEmail: admin.email,
      actionType: "admin_password_changed",
      targetType: "admin_user",
      targetId: admin.id,
      summary: `Administrator ${admin.email} updated their password`,
      request,
    });

    return apiOk({ updated: true });
  } catch (error) {
    return handleApiError(error);
  }
}
