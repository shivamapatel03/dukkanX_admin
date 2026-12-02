import { ApiError, handleApiError } from "@/server/auth/guards";

export async function POST() {
  return handleApiError(
    new ApiError(
      410,
      "EMAIL_OTP_REMOVED",
      "Email OTP verification via SMTP has been removed. Use Google linking (/api/v1/owner/link-google) or Phone OTP (/api/v1/owner/link-phone)."
    )
  );
}
