import { androidLinkGoogleSchema } from "@/server/validators/schemas";
import { apiOk, handleApiError, requireOwner } from "@/server/auth/guards";
import { getClientIp } from "@/server/auth/rate-limit";
import { linkOwnerGoogleAccount } from "@/server/services/owner-auth.service";

export async function POST(request: Request) {
  try {
    const owner = await requireOwner(request);
    const body = await request.json();
    const input = androidLinkGoogleSchema.parse(body);
    const ipAddress = getClientIp(request);

    const result = await linkOwnerGoogleAccount({
      ownerId: owner.id,
      idToken: input.idToken,
      ipAddress,
    });

    return apiOk(result);
  } catch (error) {
    return handleApiError(error);
  }
}
