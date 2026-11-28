import { and, desc, eq, gte, ilike, lte, or } from "drizzle-orm";
import { getDb } from "@/server/db";
import { adminActivityLogs } from "@/server/db/schema";
import { apiOk, handleApiError, requireAdmin } from "@/server/auth/guards";

// Audit logs are strictly append-only; no mutation or deletion endpoints are exposed.
export async function GET(request: Request) {
  try {
    await requireAdmin(request, "logs.read");
    const db = getDb();
    const url = new URL(request.url);
    const search = url.searchParams.get("search")?.trim() || "";
    const actionType = url.searchParams.get("actionType") || "";
    const adminId = url.searchParams.get("adminUserId") || "";
    const ownerId = url.searchParams.get("ownerId") || "";
    const from = url.searchParams.get("from");
    const to = url.searchParams.get("to");

    const conditions = [];
    if (actionType) {
      conditions.push(eq(adminActivityLogs.actionType, actionType));
    }
    if (adminId) {
      conditions.push(eq(adminActivityLogs.adminUserId, adminId));
    }
    if (ownerId) {
      conditions.push(eq(adminActivityLogs.targetOwnerId, ownerId));
    }
    if (from) {
      conditions.push(gte(adminActivityLogs.createdAt, new Date(from)));
    }
    if (to) {
      conditions.push(lte(adminActivityLogs.createdAt, new Date(to)));
    }
    if (search) {
      const pat = `%${search}%`;
      conditions.push(
        or(
          ilike(adminActivityLogs.summary, pat),
          ilike(adminActivityLogs.actorEmail, pat),
          ilike(adminActivityLogs.actionType, pat),
          ilike(adminActivityLogs.targetType, pat)
        )!
      );
    }

    const items = await db
      .select()
      .from(adminActivityLogs)
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(adminActivityLogs.createdAt))
      .limit(250);

    return apiOk({ items });
  } catch (error) {
    return handleApiError(error);
  }
}
