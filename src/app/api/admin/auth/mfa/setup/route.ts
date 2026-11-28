import { eq } from "drizzle-orm";
import { getDb } from "@/server/db";
import { adminUsers } from "@/server/db/schema";
import { apiOk, ApiError, handleApiError, requireAdmin } from "@/server/auth/guards";
import { createTotpSecret, generateQrDataUrl, verifyTotpCode } from "@/server/auth/crypto";
import { adminMfaEnableSchema } from "@/server/validators/schemas";
import { recordAdminAuditLog } from "@/server/services/audit";

export async function GET(request: Request) {
  try {
    const admin = await requireAdmin(request);
    const { secretBase32, otpauthUri } = createTotpSecret(admin.email);
    const qrDataUrl = await generateQrDataUrl(otpauthUri);
    return apiOk({ secretBase32, otpauthUri, qrDataUrl });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const admin = await requireAdmin(request);
    const body = await request.json();
    const input = adminMfaEnableSchema.parse(body);

    const valid = verifyTotpCode(input.secret, input.code);
    if (!valid) {
      throw new ApiError(400, "INVALID_TOTP_CODE", "Verification code did not match secret");
    }

    const db = getDb();
    await db
      .update(adminUsers)
      .set({ mfaEnabled: true, mfaSecret: input.secret, updatedAt: new Date() })
      .where(eq(adminUsers.id, admin.id));

    await recordAdminAuditLog({
      adminUserId: admin.id,
      actorEmail: admin.email,
      actionType: "admin_mfa_enabled",
      targetType: "admin_user",
      targetId: admin.id,
      summary: `Enabled TOTP MFA for ${admin.email}`,
      request,
    });

    return apiOk({ mfaEnabled: true });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request: Request) {
  try {
    const admin = await requireAdmin(request);
    const db = getDb();
    await db
      .update(adminUsers)
      .set({ mfaEnabled: false, mfaSecret: null, updatedAt: new Date() })
      .where(eq(adminUsers.id, admin.id));

    await recordAdminAuditLog({
      adminUserId: admin.id,
      actorEmail: admin.email,
      actionType: "admin_mfa_disabled",
      targetType: "admin_user",
      targetId: admin.id,
      summary: `Disabled TOTP MFA for ${admin.email}`,
      request,
    });

    return apiOk({ mfaEnabled: false });
  } catch (error) {
    return handleApiError(error);
  }
}
