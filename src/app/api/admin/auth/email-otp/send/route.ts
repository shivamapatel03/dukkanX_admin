import { ApiError, handleApiError } from "@/server/auth/guards";

export async function POST() {
  return handleApiError(
    new ApiError(
      410,
      "SMTP_REMOVED",
      "SMTP email OTP is disabled. Sign in with Administrator Password and Authenticator TOTP MFA."
    )
  );
}
