import { androidSyncPushSchema } from "@/server/validators/schemas";
import { apiOk, handleApiError, requireOwner } from "@/server/auth/guards";
import { getClientIp } from "@/server/auth/rate-limit";
import { pushOwnerShopData } from "@/server/services/sync.service";

export async function POST(request: Request) {
  try {
    const owner = await requireOwner(request);
    const body = await request.json();
    const input = androidSyncPushSchema.parse(body);
    const ipAddress = getClientIp(request);

    const result = await pushOwnerShopData({
      ownerId: owner.id,
      input,
      ipAddress,
    });

    return apiOk(result);
  } catch (error) {
    return handleApiError(error);
  }
}
