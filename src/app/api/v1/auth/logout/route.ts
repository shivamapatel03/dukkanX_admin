import { eq, and, isNull } from "drizzle-orm";
import { getDb } from "@/server/db";
import { ownerSessions, deviceNotificationTokens } from "@/server/db/schema";
import { apiOk, handleApiError, requireOwner } from "@/server/auth/guards";
import { sha256 } from "@/server/auth/crypto";
import { recordOwnerActivityEvent } from "@/server/services/audit";

export async function POST(request: Request) {
  try {
    const owner = await requireOwner(request, { allowSuspended: true });
    const db = getDb();
    const now = new Date();

    let body: { refreshToken?: string; revokeAllSessions?: boolean } = {};
    try {
      body = (await request.json()) as { refreshToken?: string; revokeAllSessions?: boolean };
    } catch {
      // Optional body
    }

    if (body.refreshToken) {
      await db
        .update(ownerSessions)
        .set({ revokedAt: now })
        .where(
          and(
            eq(ownerSessions.ownerId, owner.id),
            eq(ownerSessions.refreshTokenHash, sha256(body.refreshToken)),
            isNull(ownerSessions.revokedAt)
          )
        );
    } else if (body.revokeAllSessions) {
      await db
        .update(ownerSessions)
        .set({ revokedAt: now })
        .where(and(eq(ownerSessions.ownerId, owner.id), isNull(ownerSessions.revokedAt)));
    } else if (owner.deviceId) {
      await db
        .update(ownerSessions)
        .set({ revokedAt: now })
        .where(
          and(
            eq(ownerSessions.ownerId, owner.id),
            eq(ownerSessions.deviceId, owner.deviceId),
            isNull(ownerSessions.revokedAt)
          )
        );
      await db
        .update(deviceNotificationTokens)
        .set({ tokenStatus: "revoked", updatedAt: now })
        .where(eq(deviceNotificationTokens.deviceId, owner.deviceId));
    }

    await recordOwnerActivityEvent({
      ownerId: owner.id,
      eventType: "logout",
      description: "Owner logged out cleanly from Android app",
    });

    return apiOk({ loggedOut: true });
  } catch (error) {
    return handleApiError(error);
  }
}
