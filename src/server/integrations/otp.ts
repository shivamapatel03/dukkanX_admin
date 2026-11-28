export interface OtpDispatchResult {
  sent: boolean;
  provider: string;
  referenceId?: string;
}

export function getOtpConfigStatus() {
  const provider = (process.env.OTP_PROVIDER || "console").toLowerCase();
  const configured =
    provider === "msg91"
      ? Boolean(process.env.MSG91_AUTH_KEY && process.env.MSG91_TEMPLATE_ID)
      : provider === "fast2sms"
        ? Boolean(process.env.FAST2SMS_API_KEY)
        : provider === "2factor"
          ? Boolean(process.env.TWOFACTOR_API_KEY)
          : provider === "twilio"
            ? Boolean(
                process.env.TWILIO_ACCOUNT_SID &&
                  process.env.TWILIO_AUTH_TOKEN &&
                  process.env.TWILIO_FROM_NUMBER
              )
            : process.env.NODE_ENV !== "production";

  return { provider, configured };
}

export async function dispatchMobileOtp(params: {
  countryCode: string;
  mobileNumber: string;
  fullMobile: string;
  otp: string;
}): Promise<OtpDispatchResult> {
  const provider = (process.env.OTP_PROVIDER || "console").toLowerCase();

  if (provider === "msg91") {
    const authKey = process.env.MSG91_AUTH_KEY?.trim();
    const templateId = process.env.MSG91_TEMPLATE_ID?.trim();
    if (!authKey || !templateId) {
      throw new Error("MSG91_AUTH_KEY and MSG91_TEMPLATE_ID must be configured.");
    }
    const mobileWithoutPlus = params.fullMobile.replace(/^\+/, "");
    const res = await fetch("https://control.msg91.com/api/v5/otp", {
      method: "POST",
      headers: {
        authkey: authKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        template_id: templateId,
        mobile: mobileWithoutPlus,
        otp: params.otp,
      }),
    });
    const text = await res.text();
    let json: { request_id?: string; type?: string; message?: string } = {};
    try {
      json = JSON.parse(text) as typeof json;
    } catch {
      // non-JSON response handled below
    }
    if (!res.ok || json.type === "error") {
      throw new Error(`MSG91 OTP send failed (${res.status}): ${json.message || text}`);
    }
    return { sent: true, provider: "msg91", referenceId: json.request_id };
  }

  if (provider === "fast2sms") {
    const apiKey = process.env.FAST2SMS_API_KEY?.trim();
    if (!apiKey) {
      throw new Error("FAST2SMS_API_KEY must be configured.");
    }
    const route = (process.env.FAST2SMS_ROUTE || "q").trim();
    const bodyPayload: Record<string, string> = {
      route,
      numbers: params.mobileNumber,
    };

    if (route === "otp") {
      bodyPayload.variables_values = params.otp;
    } else if (route === "dlt") {
      const senderId = process.env.FAST2SMS_SENDER_ID?.trim() || process.env.OTP_SENDER_ID?.trim();
      const dltTemplateId = process.env.FAST2SMS_DLT_TEMPLATE_ID?.trim();
      if (!senderId || !dltTemplateId) {
        throw new Error("FAST2SMS_SENDER_ID and FAST2SMS_DLT_TEMPLATE_ID are required for DLT route.");
      }
      bodyPayload.sender_id = senderId;
      bodyPayload.message = dltTemplateId;
      bodyPayload.variables_values = params.otp;
    } else {
      // Quick SMS route (non-DLT)
      bodyPayload.message = `Your DukaanX verification OTP is ${params.otp}. Valid for 5 minutes.`;
    }

    const res = await fetch("https://www.fast2sms.com/dev/bulkV2", {
      method: "POST",
      headers: {
        authorization: apiKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(bodyPayload),
    });
    const json = (await res.json()) as {
      return?: boolean;
      request_id?: string;
      message?: string[] | string;
    };
    if (!res.ok || json.return === false) {
      throw new Error(
        `Fast2SMS OTP send failed (${res.status}): ${Array.isArray(json.message) ? json.message.join(", ") : json.message || "Unknown error"}`
      );
    }
    return { sent: true, provider: "fast2sms", referenceId: json.request_id };
  }

  if (provider === "2factor") {
    const apiKey = process.env.TWOFACTOR_API_KEY?.trim();
    if (!apiKey) {
      throw new Error("TWOFACTOR_API_KEY must be configured.");
    }
    const templateName = process.env.TWOFACTOR_TEMPLATE_NAME?.trim();
    const mobileClean = params.fullMobile.replace(/^\+/, "");
    const endpoint = templateName
      ? `https://2factor.in/API/V1/${encodeURIComponent(apiKey)}/SMS/${encodeURIComponent(mobileClean)}/${encodeURIComponent(params.otp)}/${encodeURIComponent(templateName)}`
      : `https://2factor.in/API/V1/${encodeURIComponent(apiKey)}/SMS/${encodeURIComponent(mobileClean)}/${encodeURIComponent(params.otp)}`;

    const res = await fetch(endpoint, { method: "GET" });
    const json = (await res.json()) as { Status?: string; Details?: string };
    if (!res.ok || json.Status !== "Success") {
      throw new Error(`2Factor OTP send failed (${res.status}): ${json.Details || "Unknown error"}`);
    }
    return { sent: true, provider: "2factor", referenceId: json.Details };
  }

  if (provider === "twilio") {
    const sid = process.env.TWILIO_ACCOUNT_SID?.trim();
    const token = process.env.TWILIO_AUTH_TOKEN?.trim();
    const from = process.env.TWILIO_FROM_NUMBER?.trim();
    if (!sid || !token || !from) {
      throw new Error(
        "Twilio credentials (TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM_NUMBER) are missing."
      );
    }
    const body = new URLSearchParams({
      To: params.fullMobile,
      From: from,
      Body: `Your DukaanX verification OTP is ${params.otp}. Valid for 5 minutes. Do not share with anyone.`,
    });
    const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
      method: "POST",
      headers: {
        Authorization: `Basic ${Buffer.from(`${sid}:${token}`).toString("base64")}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body,
    });
    if (!res.ok) {
      const text = await res.text();
      throw new Error(`Twilio SMS send failed (${res.status}): ${text}`);
    }
    const json = (await res.json()) as { sid?: string };
    return { sent: true, provider: "twilio", referenceId: json.sid };
  }

  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "OTP_PROVIDER must be configured (msg91, fast2sms, 2factor, or twilio) in production."
    );
  }

  // Strictly development-only server log (never returned to API caller)
  console.info(`[DukaanX DEV OTP] ${params.fullMobile} -> OTP: ${params.otp}`);
  return { sent: true, provider: "console-dev", referenceId: `dev-${Date.now()}` };
}
