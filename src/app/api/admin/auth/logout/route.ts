import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { eq, and, isNull } from "drizzle-orm";
import { getDb } from "@/server/db";
import { adminSessions } from "@/server/db/schema";
import {
  ADMIN_REFRESH_COOKIE,
  clearAdminAuthCookies,
  getOptionalAdmin,
  handleApiError,
} from "@/server/auth/guards";
import { sha256 } from "@/server/auth/crypto";
import { recordAdminAuditLog } from "@/server/services/audit";

export async function POST(request: Request) {
  try {
    const admin = await getOptionalAdmin(request);
    const cookieStore = await cookies();
    const refresh = cookieStore.get(ADMIN_REFRESH_COOKIE)?.value;

    if (refresh) {
      const db = getDb();
      await db
        .update(adminSessions)
        .set({ revokedAt: new Date() })
        .where(
          and(
            eq(adminSessions.refreshTokenHash, sha256(refresh)),
            isNull(adminSessions.revokedAt)
          )
        );
    }

    if (admin) {
      await recordAdminAuditLog({
        adminUserId: admin.id,
        actorEmail: admin.email,
        actionType: "admin_logout",
        targetType: "admin_auth",
        summary: `Administrator ${admin.email} signed out`,
        request,
      });
    }

    const res = NextResponse.json({ success: true, data: { loggedOut: true } });
    clearAdminAuthCookies(res);
    return res;
  } catch (error) {
    return handleApiError(error);
  }
}
