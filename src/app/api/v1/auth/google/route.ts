import { androidGoogleAuthSchema } from "@/server/validators/schemas";
import { apiOk, handleApiError } from "@/server/auth/guards";
import { getClientIp } from "@/server/auth/rate-limit";
import { authenticateOwnerWithGoogle } from "@/server/services/owner-auth.service";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const input = androidGoogleAuthSchema.parse(body);
    const ipAddress = getClientIp(request);

    const session = await authenticateOwnerWithGoogle({
      idToken: input.idToken,
      device: input.device,
      ipAddress,
    });

    return apiOk(session);
  } catch (error) {
    return handleApiError(error);
  }
}
