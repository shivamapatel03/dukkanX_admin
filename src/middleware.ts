import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const PUBLIC_PATHS = [
  "/login",
  "/api/admin/auth/login",
  "/api/admin/auth/refresh",
  "/api/admin/auth/mfa/verify",
  "/api/admin/auth/email-otp/send",
  "/api/admin/auth/email-otp/verify",
  "/api/admin/auth/forgot-password",
  "/api/admin/auth/reset-password",
  "/api/v1/",
  "/api/webhooks/",
  "/api/cron/",
  "/api/docs",
];

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/favicon") ||
    PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(p))
  ) {
    return NextResponse.next();
  }

  // Page routes require admin session cookie presence (full JWT + RBAC checked in API layer)
  if (!pathname.startsWith("/api/")) {
    const hasAccess = request.cookies.has("dx_admin_access");
    const hasRefresh = request.cookies.has("dx_admin_refresh");
    if (!hasAccess && !hasRefresh) {
      const loginUrl = new URL("/login", request.url);
      return NextResponse.redirect(loginUrl);
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
