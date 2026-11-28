import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { eq, and, isNull } from "drizzle-orm";
import { ZodError } from "zod";
import { getDb } from "@/server/db";
import { adminUsers, adminRoles, adminPermissions, shopOwners } from "@/server/db/schema";
import { verifyAdminAccessToken, verifyOwnerAccessToken } from "./crypto";
import { hasPermission, type AdminPermission } from "./permissions";

export const ADMIN_ACCESS_COOKIE = "dx_admin_access";
export const ADMIN_REFRESH_COOKIE = "dx_admin_refresh";

export class ApiError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function apiOk<T>(data: T, status = 200) {
  return NextResponse.json({ success: true, data }, { status });
}

export function handleApiError(error: unknown) {
  if (error instanceof ApiError) {
    return NextResponse.json(
      {
        success: false,
        error: {
          code: error.code,
          message: error.message,
          ...(error.details !== undefined ? { details: error.details } : {}),
        },
      },
      { status: error.status }
    );
  }

  if (error instanceof ZodError) {
    return NextResponse.json(
      {
        success: false,
        error: {
          code: "VALIDATION_ERROR",
          message: "Request validation failed",
          details: error.flatten(),
        },
      },
      { status: 400 }
    );
  }

  console.error("[DukaanX API Error]", error);
  return NextResponse.json(
    {
      success: false,
      error: {
        code: "INTERNAL_ERROR",
        message:
          process.env.NODE_ENV === "production"
            ? "An unexpected internal error occurred"
            : error instanceof Error
              ? error.message
              : "Unexpected internal error",
      },
    },
    { status: 500 }
  );
}

export function attachAdminAuthCookies(
  res: NextResponse,
  accessToken: string,
  refreshToken: string
) {
  const isProd = process.env.NODE_ENV === "production";
  res.cookies.set(ADMIN_ACCESS_COOKIE, accessToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: isProd,
    path: "/",
    maxAge: 60 * 30, // 30 minutes
  });
  res.cookies.set(ADMIN_REFRESH_COOKIE, refreshToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: isProd,
    path: "/",
    maxAge: 60 * 60 * 24 * 7, // 7 days
  });
}

export function clearAdminAuthCookies(res: NextResponse) {
  res.cookies.delete(ADMIN_ACCESS_COOKIE);
  res.cookies.delete(ADMIN_REFRESH_COOKIE);
}

export interface AuthenticatedAdmin {
  id: string;
  email: string;
  fullName: string;
  roleId: string;
  roleSlug: string;
  roleName: string;
  permissions: string[];
  mfaEnabled: boolean;
  emailOtpEnabled: boolean;
}

export async function getOptionalAdmin(request?: Request): Promise<AuthenticatedAdmin | null> {
  let token: string | undefined;

  if (request) {
    const authHeader = request.headers.get("authorization");
    if (authHeader?.startsWith("Bearer ")) {
      token = authHeader.slice(7).trim();
    }
  }

  if (!token) {
    const cookieStore = await cookies();
    token = cookieStore.get(ADMIN_ACCESS_COOKIE)?.value;
  }

  if (!token) return null;

  try {
    const payload = await verifyAdminAccessToken(token);
    const db = getDb();

    const [user] = await db
      .select({
        id: adminUsers.id,
        email: adminUsers.email,
        fullName: adminUsers.fullName,
        isActive: adminUsers.isActive,
        mfaEnabled: adminUsers.mfaEnabled,
        emailOtpEnabled: adminUsers.emailOtpEnabled,
        roleId: adminRoles.id,
        roleSlug: adminRoles.slug,
        roleName: adminRoles.name,
      })
      .from(adminUsers)
      .innerJoin(adminRoles, eq(adminUsers.roleId, adminRoles.id))
      .where(and(eq(adminUsers.id, payload.sub), isNull(adminUsers.deletedAt)))
      .limit(1);

    if (!user || !user.isActive) return null;

    const perms = await db
      .select({ permission: adminPermissions.permission })
      .from(adminPermissions)
      .where(eq(adminPermissions.roleId, user.roleId));

    return {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      roleId: user.roleId,
      roleSlug: user.roleSlug,
      roleName: user.roleName,
      permissions: perms.map((p) => p.permission),
      mfaEnabled: user.mfaEnabled,
      emailOtpEnabled: user.emailOtpEnabled,
    };
  } catch {
    return null;
  }
}

export async function requireAdmin(
  request: Request,
  requiredPermission?: AdminPermission
): Promise<AuthenticatedAdmin> {
  const admin = await getOptionalAdmin(request);
  if (!admin) {
    throw new ApiError(401, "UNAUTHORIZED", "Administrator authentication required");
  }
  if (requiredPermission && !hasPermission(admin.roleSlug, admin.permissions, requiredPermission)) {
    throw new ApiError(
      403,
      "FORBIDDEN",
      `Missing required permission: ${requiredPermission}`
    );
  }
  return admin;
}

export interface AuthenticatedOwner {
  id: string;
  ownerCode: string;
  fullName: string;
  countryCode: string;
  mobileNumber: string | null;
  fullMobile: string | null;
  email: string | null;
  emailVerified: boolean;
  accountStatus: string;
  verificationStatus: string;
  deviceId?: string;
}

export async function requireOwner(
  request: Request,
  options: { allowSuspended?: boolean } = {}
): Promise<AuthenticatedOwner> {
  const authHeader = request.headers.get("authorization");
  if (!authHeader?.startsWith("Bearer ")) {
    throw new ApiError(401, "UNAUTHORIZED", "Bearer access token is required");
  }

  const token = authHeader.slice(7).trim();
  let payload;
  try {
    payload = await verifyOwnerAccessToken(token);
  } catch {
    throw new ApiError(401, "INVALID_TOKEN", "Access token is invalid or expired");
  }

  const db = getDb();
  const [owner] = await db
    .select()
    .from(shopOwners)
    .where(and(eq(shopOwners.id, payload.sub), isNull(shopOwners.deletedAt)))
    .limit(1);

  if (!owner) {
    throw new ApiError(401, "OWNER_NOT_FOUND", "Owner account no longer exists");
  }

  if (owner.accountStatus === "deactivated") {
    throw new ApiError(403, "ACCOUNT_DEACTIVATED", "Your DukaanX account has been deactivated");
  }

  if (!options.allowSuspended && owner.accountStatus === "suspended") {
    throw new ApiError(
      403,
      "ACCOUNT_SUSPENDED",
      "Your DukaanX account is currently suspended. Contact DukaanX support."
    );
  }

  return {
    id: owner.id,
    ownerCode: owner.ownerCode,
    fullName: owner.fullName,
    countryCode: owner.countryCode,
    mobileNumber: owner.mobileNumber,
    fullMobile: owner.fullMobile,
    email: owner.email,
    emailVerified: owner.emailVerified,
    accountStatus: owner.accountStatus,
    verificationStatus: owner.verificationStatus,
    deviceId: payload.deviceId,
  };
}

export function requireCronAuth(request: Request) {
  const secret = process.env.CRON_SECRET;
  const auth = request.headers.get("authorization");
  if (!secret) {
    if (process.env.NODE_ENV === "production") {
      throw new ApiError(500, "CRON_NOT_CONFIGURED", "CRON_SECRET is not configured");
    }
    return;
  }
  if (auth !== `Bearer ${secret}`) {
    throw new ApiError(401, "UNAUTHORIZED", "Invalid cron authorization");
  }
}
