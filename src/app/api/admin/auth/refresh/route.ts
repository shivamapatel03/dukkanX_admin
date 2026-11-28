import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { eq, and, isNull } from "drizzle-orm";
import { getDb } from "@/server/db";
import { adminSessions, adminUsers, adminRoles, adminPermissions } from "@/server/db/schema";
import {
  ADMIN_REFRESH_COOKIE,
  ApiError,
  attachAdminAuthCookies,
  clearAdminAuthCookies,
  handleApiError,
} from "@/server/auth/guards";
import { generateRandomToken, sha256, signAdminAccessToken } from "@/server/auth/crypto";
import { getClientIp } from "@/server/auth/rate-limit";

export async function POST(request: Request) {
  try {
    const cookieStore = await cookies();
    const refresh = cookieStore.get(ADMIN_REFRESH_COOKIE)?.value;
    if (!refresh) {
      throw new ApiError(401, "NO_REFRESH_TOKEN", "Refresh token cookie missing");
    }

    const db = getDb();
    const now = new Date();
    const [session] = await db
      .select()
      .from(adminSessions)
      .where(
        and(eq(adminSessions.refreshTokenHash, sha256(refresh)), isNull(adminSessions.revokedAt))
      )
      .limit(1);

    if (!session || session.expiresAt.getTime() <= now.getTime()) {
      const res = NextResponse.json(
        { success: false, error: { code: "SESSION_EXPIRED", message: "Session expired" } },
        { status: 401 }
      );
      clearAdminAuthCookies(res);
      return res;
    }

    const [userRow] = await db
      .select({ user: adminUsers, role: adminRoles })
      .from(adminUsers)
      .innerJoin(adminRoles, eq(adminUsers.roleId, adminRoles.id))
      .where(and(eq(adminUsers.id, session.adminUserId), isNull(adminUsers.deletedAt)))
      .limit(1);

    if (!userRow || !userRow.user.isActive) {
      throw new ApiError(403, "ACCOUNT_DISABLED", "Admin account inactive");
    }

    const perms = await db
      .select({ permission: adminPermissions.permission })
      .from(adminPermissions)
      .where(eq(adminPermissions.roleId, userRow.role.id));

    const permissionList = perms.map((p) => p.permission);
    const accessToken = await signAdminAccessToken({
      sub: userRow.user.id,
      email: userRow.user.email,
      roleSlug: userRow.role.slug,
      permissions: permissionList,
    });

    const newRefresh = generateRandomToken(36);
    await db
      .update(adminSessions)
      .set({ revokedAt: now })
      .where(eq(adminSessions.id, session.id));

    await db.insert(adminSessions).values({
      adminUserId: userRow.user.id,
      refreshTokenHash: sha256(newRefresh),
      ipAddress: getClientIp(request),
      userAgent: request.headers.get("user-agent") || null,
      expiresAt: new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000),
    });

    const res = NextResponse.json({ success: true, data: { refreshed: true } });
    attachAdminAuthCookies(res, accessToken, newRefresh);
    return res;
  } catch (error) {
    return handleApiError(error);
  }
}
