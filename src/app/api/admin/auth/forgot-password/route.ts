import { ApiError, handleApiError } from "@/server/auth/guards";

export async function POST() {
  return handleApiError(
    new ApiError(
      410,
      "SMTP_REMOVED",
      "SMTP password reset emails are disabled. Ask a Super Admin to reset credentials or update via seed."
    )
  );
}
