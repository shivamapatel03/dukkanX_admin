import { apiOk, handleApiError } from "@/server/auth/guards";
import { getPlatformConfig } from "@/server/services/config.service";

export async function GET(request: Request) {
  try {
    const config = await getPlatformConfig();
    const url = new URL(request.url);
    const currentVersionCodeParam = url.searchParams.get("versionCode");
    const currentVersionCode = currentVersionCodeParam ? Number(currentVersionCodeParam) : null;

    const criticalUpdateRequired =
      currentVersionCode !== null && !Number.isNaN(currentVersionCode)
        ? currentVersionCode < config.minSupportedVersionCode ||
          (config.forceUpdate && currentVersionCode < config.latestVersionCode)
        : config.forceUpdate;

    const optionalUpdateAvailable =
      currentVersionCode !== null && !Number.isNaN(currentVersionCode)
        ? currentVersionCode < config.latestVersionCode
        : config.updateAvailable;

    return apiOk({
      latestAppVersion: config.latestAppVersion,
      latestVersionCode: config.latestVersionCode,
      minSupportedVersion: config.minSupportedVersion,
      minSupportedVersionCode: config.minSupportedVersionCode,
      updateAvailable: optionalUpdateAvailable,
      forceUpdate: criticalUpdateRequired,
      updateMessage: config.updateMessage,
      maintenanceMode: config.maintenanceMode,
      maintenanceNotice: config.maintenanceNotice,
      playStoreUrl: config.playStoreUrl,
      supportEmail: config.supportEmail,
      supportPhone: config.supportPhone,
      supportWhatsapp: config.supportWhatsapp,
      privacyPolicy: config.privacyPolicy,
      termsAndConditions: config.termsAndConditions,
      // Offline-first safeguard: optional updates must never block local POS data
      localRetailAccessPolicy: "always_allowed",
    });
  } catch (error) {
    return handleApiError(error);
  }
}
