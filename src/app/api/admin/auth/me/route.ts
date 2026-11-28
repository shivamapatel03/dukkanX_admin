import { apiOk, handleApiError, requireAdmin } from "@/server/auth/guards";

export async function GET(request: Request) {
  try {
    const admin = await requireAdmin(request);
    return apiOk({ admin });
  } catch (error) {
    return handleApiError(error);
  }
}
