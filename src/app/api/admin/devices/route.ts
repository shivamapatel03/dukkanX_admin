import { and, desc, eq, ilike, isNull, or } from "drizzle-orm";
import { getDb } from "@/server/db";
import { ownerDevices, shopOwners, deviceNotificationTokens } from "@/server/db/schema";
import { apiOk, handleApiError, requireAdmin } from "@/server/auth/guards";
import { getPlatformConfig } from "@/server/services/config.service";

export async function GET(request: Request) {
  try {
    await requireAdmin(request, "devices.read");
    const db = getDb();
    const url = new URL(request.url);
    const search = url.searchParams.get("search")?.trim() || "";
    const tokenStatus = url.searchParams.get("tokenStatus") || "";
    const outdatedOnly = url.searchParams.get("outdated") === "true";

    const config = await getPlatformConfig();

    const conditions = [isNull(ownerDevices.deletedAt)];
    if (search) {
      const pat = `%${search}%`;
      conditions.push(
        or(
          ilike(ownerDevices.deviceModel, pat),
          ilike(ownerDevices.deviceIdentifier, pat),
          ilike(ownerDevices.appVersion, pat),
          ilike(shopOwners.fullName, pat),
          ilike(shopOwners.ownerCode, pat),
          ilike(shopOwners.fullMobile, pat)
        )!
      );
    }

    const rows = await db
      .select({
        device: ownerDevices,
        ownerCode: shopOwners.ownerCode,
        ownerName: shopOwners.fullName,
        ownerMobile: shopOwners.fullMobile,
        tokenStatus: deviceNotificationTokens.tokenStatus,
        lastTokenRefresh: deviceNotificationTokens.lastRefreshedAt,
        lastDeliveryError: deviceNotificationTokens.lastDeliveryError,
      })
      .from(ownerDevices)
      .innerJoin(shopOwners, eq(ownerDevices.ownerId, shopOwners.id))
      .leftJoin(deviceNotificationTokens, eq(deviceNotificationTokens.deviceId, ownerDevices.id))
      .where(and(...conditions))
      .orderBy(desc(ownerDevices.lastActiveAt))
      .limit(300);

    let items = rows.map((r) => {
      const isOutdated =
        r.device.appVersionCode !== null
          ? r.device.appVersionCode < config.latestVersionCode
          : r.device.appVersion !== config.latestAppVersion;
      return {
        id: r.device.id,
        deviceIdentifier: r.device.deviceIdentifier,
        ownerId: r.device.ownerId,
        ownerCode: r.ownerCode,
        ownerName: r.ownerName,
        ownerMobile: r.ownerMobile,
        deviceModel: r.device.deviceModel,
        androidVersion: r.device.androidVersion,
        appVersion: r.device.appVersion,
        appVersionCode: r.device.appVersionCode,
        isOutdated,
        registeredAt: r.device.registeredAt.toISOString(),
        lastActiveAt: r.device.lastActiveAt.toISOString(),
        lastSyncAt: r.device.lastSyncAt.toISOString(),
        isActive: r.device.isActive,
        tokenStatus: r.tokenStatus ?? "none",
        lastTokenRefresh: r.lastTokenRefresh?.toISOString() ?? null,
        lastDeliveryError: r.lastDeliveryError ?? null,
      };
    });

    if (tokenStatus) {
      items = items.filter((d) => d.tokenStatus === tokenStatus);
    }
    if (outdatedOnly) {
      items = items.filter((d) => d.isOutdated);
    }

    const versionBreakdown = items.reduce<Record<string, number>>((acc, d) => {
      acc[d.appVersion] = (acc[d.appVersion] ?? 0) + 1;
      return acc;
    }, {});

    return apiOk({
      latestAppVersion: config.latestAppVersion,
      minSupportedVersion: config.minSupportedVersion,
      versionBreakdown,
      items,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
