import crypto from "crypto";
import bcrypt from "bcryptjs";
import { SignJWT, jwtVerify } from "jose";
import * as OTPAuth from "otpauth";
import QRCode from "qrcode";

const DEV_FALLBACK_SALT = "dukaanx-dev-only-secret-change-in-production-env";

function getSecret(envVar: string, label: string): Uint8Array {
  const val = process.env[envVar];
  if (!val || val.trim().length < 16) {
    if (process.env.NODE_ENV === "production") {
      throw new Error(`Security error: ${envVar} (${label}) must be configured (>=16 chars) in production.`);
    }
    return new TextEncoder().encode(`${DEV_FALLBACK_SALT}-${envVar}`);
  }
  return new TextEncoder().encode(val);
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export function sha256(input: string): string {
  return crypto.createHash("sha256").update(input).digest("hex");
}

export function generateRandomToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString("hex");
}

export function generateNumericOtp(digits = 6): string {
  const min = 10 ** (digits - 1);
  const max = 10 ** digits;
  return String(crypto.randomInt(min, max));
}

export interface AdminAccessPayload {
  sub: string;
  email: string;
  roleSlug: string;
  permissions: string[];
  type: "admin_access";
}

export interface AdminMfaPendingPayload {
  sub: string;
  email: string;
  type: "admin_mfa_pending";
}

export interface OwnerAccessPayload {
  sub: string;
  ownerCode: string;
  email?: string;
  mobile?: string;
  deviceId?: string;
  type: "owner_access";
}

export async function signAdminAccessToken(payload: Omit<AdminAccessPayload, "type">): Promise<string> {
  return new SignJWT({ ...payload, type: "admin_access" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("30m")
    .sign(getSecret("ADMIN_JWT_SECRET", "Admin JWT Secret"));
}

export async function verifyAdminAccessToken(token: string): Promise<AdminAccessPayload> {
  const { payload } = await jwtVerify(token, getSecret("ADMIN_JWT_SECRET", "Admin JWT Secret"));
  if (payload.type !== "admin_access" || typeof payload.sub !== "string") {
    throw new Error("Invalid admin access token");
  }
  return payload as unknown as AdminAccessPayload;
}

export async function signAdminMfaPendingToken(sub: string, email: string): Promise<string> {
  return new SignJWT({ sub, email, type: "admin_mfa_pending" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("5m")
    .sign(getSecret("ADMIN_JWT_SECRET", "Admin JWT Secret"));
}

export async function verifyAdminMfaPendingToken(token: string): Promise<AdminMfaPendingPayload> {
  const { payload } = await jwtVerify(token, getSecret("ADMIN_JWT_SECRET", "Admin JWT Secret"));
  if (payload.type !== "admin_mfa_pending" || typeof payload.sub !== "string") {
    throw new Error("Invalid MFA challenge token");
  }
  return payload as unknown as AdminMfaPendingPayload;
}

export async function signOwnerAccessToken(payload: Omit<OwnerAccessPayload, "type">): Promise<string> {
  return new SignJWT({ ...payload, type: "owner_access" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("1h")
    .sign(getSecret("OWNER_JWT_SECRET", "Owner JWT Secret"));
}

export async function verifyOwnerAccessToken(token: string): Promise<OwnerAccessPayload> {
  const { payload } = await jwtVerify(token, getSecret("OWNER_JWT_SECRET", "Owner JWT Secret"));
  if (payload.type !== "owner_access" || typeof payload.sub !== "string") {
    throw new Error("Invalid owner access token");
  }
  return payload as unknown as OwnerAccessPayload;
}

export function createTotpSecret(email: string): {
  secretBase32: string;
  otpauthUri: string;
} {
  const secret = new OTPAuth.Secret({ size: 20 });
  const totp = new OTPAuth.TOTP({
    issuer: "DukaanX Admin",
    label: email,
    algorithm: "SHA1",
    digits: 6,
    period: 30,
    secret,
  });
  return {
    secretBase32: secret.base32,
    otpauthUri: totp.toString(),
  };
}

export async function generateQrDataUrl(uri: string): Promise<string> {
  return QRCode.toDataURL(uri, {
    margin: 2,
    color: {
      dark: "#A3F45B",
      light: "#151515",
    },
  });
}

export function verifyTotpCode(secretBase32: string, code: string): boolean {
  const totp = new OTPAuth.TOTP({
    issuer: "DukaanX Admin",
    algorithm: "SHA1",
    digits: 6,
    period: 30,
    secret: OTPAuth.Secret.fromBase32(secretBase32),
  });
  const delta = totp.validate({ token: code.trim(), window: 1 });
  return delta !== null;
}

export function verifyHmacSha256Signature(
  payload: string,
  expectedSignature: string,
  secret: string
): boolean {
  const normalizedSecret = secret.trim();
  const normalizedSignature = expectedSignature.trim().toLowerCase();
  if (!normalizedSecret || !normalizedSignature) return false;
  const computed = crypto
    .createHmac("sha256", normalizedSecret)
    .update(payload)
    .digest("hex");
  const a = Buffer.from(computed, "utf8");
  const b = Buffer.from(normalizedSignature, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}
