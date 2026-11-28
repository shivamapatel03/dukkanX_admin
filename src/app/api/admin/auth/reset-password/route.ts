import { eq, and, isNull } from "drizzle-orm";
import { getDb } from "@/server/db";
import { adminPasswordResets, adminUsers, adminSessions } from "@/server/db/schema";
import { adminResetPasswordSchema } from "@/server/validators/schemas";
import { apiOk, ApiError, handleApiError } from "@/server/auth/guards";
import { hashPassword, sha256 } from "@/server/auth/crypto";
import { recordAdminAuditLog } from "@/server/services/audit";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const input = adminResetPasswordSchema.parse(body);
    const db = getDb();
    const now = new Date();

    const [resetRow] = await db
      .select()
      .from(adminPasswordResets)
      .where(
        and(
          eq(adminPasswordResets.tokenHash, sha256(input.token)),
          isNull(adminPasswordResets.usedAt)
        )
      )
      .limit(1);

    if (!resetRow || resetRow.expiresAt.getTime() <= now.getTime()) {
      throw new ApiError(400, "INVALID_RESET_TOKEN", "Password reset token is invalid or expired");
    }

    const passwordHash = await hashPassword(input.newPassword);

    await db
      .update(adminUsers)
      .set({
        passwordHash,
        failedLoginAttempts: 0,
        lockedUntil: null,
        updatedAt: now,
      })
      .where(eq(adminUsers.id, resetRow.adminUserId));

    await db
      .update(adminPasswordResets)
      .set({ usedAt: now })
      .where(eq(adminPasswordResets.id, resetRow.id));

    await db
      .update(adminSessions)
      .set({ revokedAt: now })
      .where(eq(adminSessions.adminUserId, resetRow.adminUserId));

    await recordAdminAuditLog({
      adminUserId: resetRow.adminUserId,
      actionType: "admin_password_reset_completed",
      targetType: "admin_auth",
      summary: "Administrator completed password reset and revoked prior sessions",
      request,
    });

    return apiOk({ reset: true });
  } catch (error) {
    return handleApiError(error);
  }
}
