import { apiOk, handleApiError, requireOwner } from "@/server/auth/guards";
import { pullOwnerShopData } from "@/server/services/sync.service";

export async function GET(request: Request) {
  try {
    const owner = await requireOwner(request, { allowSuspended: true });
    const url = new URL(request.url);
    const since = url.searchParams.get("since");

    const data = await pullOwnerShopData({
      ownerId: owner.id,
      since,
    });

    return apiOk(data);
  } catch (error) {
    return handleApiError(error);
  }
}
