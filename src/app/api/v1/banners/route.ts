import { verifyOwnerAccessToken } from "@/server/auth/crypto";
import { apiOk, handleApiError } from "@/server/auth/guards";
import { getActiveDashboardBanners } from "@/server/services/banner.service";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const placement = url.searchParams.get("placement") || "home_dashboard";
    const origin = process.env.NEXT_PUBLIC_APP_URL || url.origin;

    let ownerId: string | null = null;
    const authHeader = request.headers.get("authorization");
    if (authHeader?.startsWith("Bearer ")) {
      try {
        const payload = await verifyOwnerAccessToken(authHeader.slice(7).trim());
        ownerId = payload.sub;
      } catch {
        // Fall back to public banners so dashboard home never breaks on stale tokens
      }
    }

    const banners = await getActiveDashboardBanners({
      placement,
      ownerId,
      origin,
    });

    return apiOk({ banners });
  } catch (error) {
    return handleApiError(error);
  }
}
