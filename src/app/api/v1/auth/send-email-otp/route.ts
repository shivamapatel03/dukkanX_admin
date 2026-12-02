import { ApiError, handleApiError } from "@/server/auth/guards";

export async function POST() {
  return handleApiError(
    new ApiError(
      410,
      "EMAIL_OTP_REMOVED",
      "Email OTP via SMTP has been removed. Please sign in with Google or your mobile number."
    )
  );
}
