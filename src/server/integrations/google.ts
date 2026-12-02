import { createRemoteJWKSet, decodeJwt, jwtVerify } from "jose";
import { ApiError } from "@/server/auth/guards";

const GOOGLE_JWKS = createRemoteJWKSet(
  new URL("https://www.googleapis.com/oauth2/v3/certs")
);

function getConfiguredGoogleClientIds(): string[] {
  const raw =
    process.env.GOOGLE_CLIENT_ID ||
    process.env.GOOGLE_OAUTH_CLIENT_IDS ||
    "";
  return raw
    .split(",")
    .map((id) => id.trim().replace(/^["']|["']$/g, ""))
    .filter(Boolean);
}

export function getGoogleOAuthConfigStatus() {
  const clientIds = getConfiguredGoogleClientIds();
  return {
    provider: "google-oauth" as const,
    configured: clientIds.length > 0,
    clientIdPrefix: clientIds[0] ? `${clientIds[0].slice(0, 14)}...` : null,
  };
}

export async function verifyGoogleIdToken(idToken: string): Promise<{
  googleSub: string;
  email: string;
  fullName: string;
  emailVerified: boolean;
}> {
  const clientIds = getConfiguredGoogleClientIds();
  if (clientIds.length === 0) {
    throw new ApiError(
      500,
      "GOOGLE_OAUTH_NOT_CONFIGURED",
      "Google OAuth login is not configured on the server (missing GOOGLE_CLIENT_ID)."
    );
  }

  try {
    const { payload } = await jwtVerify(idToken.trim(), GOOGLE_JWKS, {
      issuer: ["https://accounts.google.com", "accounts.google.com"],
      audience: clientIds,
    });

    const googleSub = typeof payload.sub === "string" ? payload.sub.trim() : "";
    const email = typeof payload.email === "string" ? payload.email.toLowerCase().trim() : "";
    const emailVerified = payload.email_verified === true;
    const rawName = typeof payload.name === "string" ? payload.name.trim() : "";

    if (!googleSub || !email) {
      throw new ApiError(401, "INVALID_GOOGLE_TOKEN", "Google token is missing account email details.");
    }

    if (!emailVerified) {
      throw new ApiError(
        401,
        "GOOGLE_EMAIL_UNVERIFIED",
        "Your Google account email must be verified before signing in."
      );
    }

    const fallbackName = email.split("@")[0].replace(/[._-]+/g, " ").trim() || "Shop Owner";

    return {
      googleSub,
      email,
      fullName: rawName || fallbackName,
      emailVerified: true,
    };
  } catch (err) {
    if (err instanceof ApiError) throw err;

    let tokenAud: string | string[] | undefined;
    try {
      const claims = decodeJwt(idToken.trim());
      tokenAud = claims.aud;
    } catch {
      // ignore malformed JWT decode errors
    }

    const audMismatch =
      typeof tokenAud === "string"
        ? !clientIds.includes(tokenAud)
        : Array.isArray(tokenAud)
          ? !tokenAud.some((a) => clientIds.includes(a))
          : false;

    console.error("[DukaanX Google Auth] Token verification failed", {
      errorName: err instanceof Error ? err.name : "UnknownError",
      errorMessage: err instanceof Error ? err.message : String(err),
      audMismatch,
      configuredClientCount: clientIds.length,
    });

    if (audMismatch) {
      throw new ApiError(
        401,
        "INVALID_GOOGLE_TOKEN",
        "Google sign-in client ID mismatch. Ensure Android uses the matching Web Client ID."
      );
    }

    throw new ApiError(
      401,
      "INVALID_GOOGLE_TOKEN",
      "Google sign-in token is invalid or expired. Please try signing in again."
    );
  }
}
