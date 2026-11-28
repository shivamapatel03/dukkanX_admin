import { eq, and, isNull } from "drizzle-orm";
import { getDb } from "@/server/db";
import { adminUsers, adminPasswordResets } from "@/server/db/schema";
import { adminForgotPasswordSchema } from "@/server/validators/schemas";
import { apiOk, ApiError, handleApiError } from "@/server/auth/guards";
import { checkRateLimit, getClientIp } from "@/server/auth/rate-limit";
import { generateRandomToken, sha256 } from "@/server/auth/crypto";
import { sendTransactionalEmail } from "@/server/integrations/email";
import { recordAdminAuditLog } from "@/server/services/audit";

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    const rate = checkRateLimit(`admin-forgot:${ip}`, 5, 15 * 60 * 1000);
    if (!rate.allowed) {
      throw new ApiError(429, "RATE_LIMITED", "Too many password reset requests");
    }

    const body = await request.json();
    const input = adminForgotPasswordSchema.parse(body);
    const email = input.email.toLowerCase().trim();
    const db = getDb();

    const [admin] = await db
      .select()
      .from(adminUsers)
      .where(and(eq(adminUsers.email, email), isNull(adminUsers.deletedAt)))
      .limit(1);

    if (admin && admin.isActive) {
      const token = generateRandomToken(32);
      const expiresAt = new Date(Date.now() + 30 * 60 * 1000);

      await db.insert(adminPasswordResets).values({
        adminUserId: admin.id,
        tokenHash: sha256(token),
        expiresAt,
      });

      const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
      const resetLink = `${appUrl}/login?resetToken=${token}`;

      await sendTransactionalEmail({
        to: admin.email,
        subject: "DukaanX Super Admin Password Reset",
        purpose: "admin_password_reset",
        adminUserId: admin.id,
        text: `Use the following link within 30 minutes to reset your DukaanX admin password:\n${resetLink}`,
      });

      await recordAdminAuditLog({
        adminUserId: admin.id,
        actorEmail: admin.email,
        actionType: "admin_password_reset_requested",
        targetType: "admin_auth",
        summary: `Password reset requested for ${admin.email}`,
        request,
      });
    }

    // Always return generic success to avoid email enumeration
    return apiOk({
      message: "If an administrator account exists for that email, reset instructions have been sent.",
    });
  } catch (error) {
    return handleApiError(error);
  }
}
