import { getDb } from "@/server/db";
import { adminActivityLogs, ownerActivityEvents } from "@/server/db/schema";

export interface AdminAuditInput {
  adminUserId?: string | null;
  actorEmail?: string | null;
  actionType: string;
  targetType: string;
  targetId?: string | null;
  targetOwnerId?: string | null;
  summary: string;
  details?: Record<string, unknown>;
  request?: Request;
}

export async function recordAdminAuditLog(input: AdminAuditInput): Promise<void> {
  try {
    const db = getDb();
    const ipAddress =
      input.request?.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      input.request?.headers.get("x-real-ip") ||
      null;
    const userAgent = input.request?.headers.get("user-agent") || null;

    await db.insert(adminActivityLogs).values({
      adminUserId: input.adminUserId ?? null,
      actorEmail: input.actorEmail ?? null,
      actionType: input.actionType,
      targetType: input.targetType,
      targetId: input.targetId ?? null,
      targetOwnerId: input.targetOwnerId ?? null,
      summary: input.summary,
      details: input.details ?? {},
      ipAddress,
      userAgent,
    });
  } catch (err) {
    console.error("[DukaanX Audit] Failed to write admin activity log:", err);
  }
}

export async function recordOwnerActivityEvent(input: {
  ownerId: string;
  eventType: string;
  description: string;
  metadata?: Record<string, unknown>;
  ipAddress?: string | null;
}): Promise<void> {
  try {
    const db = getDb();
    await db.insert(ownerActivityEvents).values({
      ownerId: input.ownerId,
      eventType: input.eventType,
      description: input.description,
      metadata: input.metadata ?? {},
      ipAddress: input.ipAddress ?? null,
    });
  } catch (err) {
    console.error("[DukaanX Owner Event] Failed to record owner activity:", err);
  }
}
