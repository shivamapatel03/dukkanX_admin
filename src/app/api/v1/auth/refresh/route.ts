import { androidRefreshTokenSchema } from "@/server/validators/schemas";
import { apiOk, handleApiError } from "@/server/auth/guards";
import { refreshOwnerAuthSession } from "@/server/services/owner-auth.service";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const input = androidRefreshTokenSchema.parse(body);
    const tokens = await refreshOwnerAuthSession(input.refreshToken);
    return apiOk(tokens);
  } catch (error) {
    return handleApiError(error);
  }
}
