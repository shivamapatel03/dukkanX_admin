import { ApiError } from "@/server/auth/guards";

export function getTwilioConfigStatus() {
  const accountSid = process.env.TWILIO_ACCOUNT_SID?.trim();
  const authToken = process.env.TWILIO_AUTH_TOKEN?.trim();
  const verifyServiceSid = process.env.TWILIO_VERIFY_SERVICE_SID?.trim();
  return {
    provider: "twilio-verify" as const,
    configured: Boolean(accountSid && authToken && verifyServiceSid),
    accountSidPrefix: accountSid ? `${accountSid.slice(0, 6)}...` : null,
    verifyServiceSidPrefix: verifyServiceSid ? `${verifyServiceSid.slice(0, 6)}...` : null,
  };
}

export function normalizePhoneNumber(countryCodeInput: string | undefined, mobileInput: string) {
  const rawCountry = (countryCodeInput || "+91").trim();
  const countryDigits = rawCountry.replace(/\D/g, "") || "91";
  const countryCode = `+${countryDigits}`;

  const rawTrimmed = mobileInput.trim();
  let digits = rawTrimmed.replace(/\D/g, "");

  if (rawTrimmed.startsWith("+") && digits.startsWith(countryDigits) && digits.length > countryDigits.length + 5) {
    digits = digits.slice(countryDigits.length);
  } else if (countryCode === "+91" && digits.length === 12 && digits.startsWith("91")) {
    digits = digits.slice(2);
  } else if (countryCode === "+91" && digits.length === 11 && digits.startsWith("0")) {
    digits = digits.slice(1);
  }

  if (countryCode === "+91" && !/^[6-9]\d{9}$/.test(digits)) {
    throw new ApiError(
      400,
      "INVALID_PHONE_NUMBER",
      "Please enter a valid 10-digit Indian mobile number."
    );
  }

  const fullMobile = `${countryCode}${digits}`;
  if (!/^\+[1-9]\d{6,14}$/.test(fullMobile)) {
    throw new ApiError(
      400,
      "INVALID_PHONE_NUMBER",
      "Please enter a valid mobile number with country code."
    );
  }

  return {
    countryCode,
    mobileNumber: digits,
    fullMobile,
  };
}

function getTwilioCredentials() {
  const accountSid = process.env.TWILIO_ACCOUNT_SID?.trim();
  const authToken = process.env.TWILIO_AUTH_TOKEN?.trim();
  const verifyServiceSid = process.env.TWILIO_VERIFY_SERVICE_SID?.trim();
  return { accountSid, authToken, verifyServiceSid };
}

function buildTwilioAuthHeader(accountSid: string, authToken: string): string {
  return `Basic ${Buffer.from(`${accountSid}:${authToken}`, "utf8").toString("base64")}`;
}

export async function sendTwilioVerificationSms(toE164: string): Promise<{
  sent: boolean;
  provider: string;
  verificationSid?: string;
}> {
  const { accountSid, authToken, verifyServiceSid } = getTwilioCredentials();
  if (!accountSid || !authToken || !verifyServiceSid) {
    if (process.env.NODE_ENV !== "production") {
      console.info(`[DukaanX DEV SMS OTP] To: ${toE164} | Dev verification code: 123456`);
      return { sent: true, provider: "console-dev", verificationSid: `dev-${Date.now()}` };
    }
    throw new ApiError(
      500,
      "SMS_NOT_CONFIGURED",
      "Twilio Verify SMS service is not configured on the server."
    );
  }

  const endpoint = `https://verify.twilio.com/v2/Services/${encodeURIComponent(verifyServiceSid)}/Verifications`;
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      Authorization: buildTwilioAuthHeader(accountSid, authToken),
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({
      To: toE164,
      Channel: "sms",
    }),
  });

  const payload = (await response.json().catch(() => ({}))) as {
    sid?: string;
    status?: string;
    code?: number;
    message?: string;
  };

  if (!response.ok) {
    if (payload.code === 60200 || response.status === 400) {
      throw new ApiError(400, "INVALID_PHONE_NUMBER", payload.message || "Invalid mobile number.");
    }
    if (payload.code === 20429 || payload.code === 60203 || response.status === 429) {
      throw new ApiError(
        429,
        "OTP_RATE_LIMITED",
        "Too many OTP attempts with SMS carrier. Please wait a minute before retrying."
      );
    }
    if (payload.code === 21608 || payload.code === 21211) {
      throw new ApiError(
        400,
        "SMS_TRIAL_UNVERIFIED_NUMBER",
        "Phone number is unverified on the Twilio trial account or invalid."
      );
    }
    throw new ApiError(
      502,
      "SMS_DELIVERY_FAILED",
      payload.message || "Failed to send SMS OTP via Twilio."
    );
  }

  return {
    sent: true,
    provider: "twilio-verify",
    verificationSid: payload.sid,
  };
}

export async function verifyTwilioSmsCode(
  toE164: string,
  code: string
): Promise<{ approved: boolean; provider: string; verificationSid?: string }> {
  const cleanCode = code.trim();
  const { accountSid, authToken, verifyServiceSid } = getTwilioCredentials();

  if (!accountSid || !authToken || !verifyServiceSid) {
    if (process.env.NODE_ENV !== "production") {
      if (cleanCode !== "123456") {
        throw new ApiError(400, "INVALID_OTP", "Invalid verification code (dev code is 123456).");
      }
      return { approved: true, provider: "console-dev" };
    }
    throw new ApiError(
      500,
      "SMS_NOT_CONFIGURED",
      "Twilio Verify SMS service is not configured on the server."
    );
  }

  const endpoint = `https://verify.twilio.com/v2/Services/${encodeURIComponent(verifyServiceSid)}/VerificationCheck`;
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      Authorization: buildTwilioAuthHeader(accountSid, authToken),
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({
      To: toE164,
      Code: cleanCode,
    }),
  });

  const payload = (await response.json().catch(() => ({}))) as {
    sid?: string;
    status?: string;
    code?: number;
    message?: string;
  };

  if (!response.ok) {
    if (response.status === 404 || payload.code === 20404) {
      throw new ApiError(
        400,
        "OTP_EXPIRED",
        "OTP expired or no active verification exists. Please request a new OTP."
      );
    }
    if (payload.code === 60202 || response.status === 429) {
      throw new ApiError(
        429,
        "OTP_MAX_ATTEMPTS",
        "Maximum OTP check attempts reached. Please request a new OTP."
      );
    }
    throw new ApiError(
      400,
      "INVALID_OTP",
      payload.message || "Unable to verify OTP code. Please try again."
    );
  }

  if (payload.status !== "approved") {
    throw new ApiError(400, "INVALID_OTP", "Invalid or expired OTP code. Please try again.");
  }

  return {
    approved: true,
    provider: "twilio-verify",
    verificationSid: payload.sid,
  };
}
