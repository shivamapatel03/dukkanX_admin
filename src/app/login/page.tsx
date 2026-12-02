"use client";

import React, { useState, useEffect, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Lock, ShieldAlert, KeyRound } from "lucide-react";
import { adminFetch, ClientApiError } from "@/lib/admin-client";
import { Button, Card, ErrorBanner, Input } from "@/components/ui/primitives";

function LoginFormInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const resetTokenFromUrl = searchParams.get("resetToken") || "";

  const [mode, setMode] = useState<"login" | "mfa_totp" | "reset">(
    resetTokenFromUrl ? "reset" : "login"
  );

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [mfaToken, setMfaToken] = useState("");
  const [otpCode, setOtpCode] = useState("");

  const [resetToken, setResetToken] = useState(resetTokenFromUrl);
  const [newPassword, setNewPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  useEffect(() => {
    if (resetTokenFromUrl) {
      setMode("reset");
      setResetToken(resetTokenFromUrl);
    }
  }, [resetTokenFromUrl]);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setLoading(true);

    try {
      const res = await adminFetch<{
        mfaRequired: boolean;
        mfaType?: "totp";
        mfaToken?: string;
      }>("/api/admin/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
        skipAutoRedirect: true,
      });

      if (res.mfaRequired && res.mfaToken) {
        setMfaToken(res.mfaToken);
        setOtpCode("");
        setMode("mfa_totp");
      } else {
        router.push("/");
      }
    } catch (err) {
      setError(err instanceof ClientApiError ? err.message : "Login failed");
    } finally {
      setLoading(false);
    }
  }

  async function handleTotpVerify(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await adminFetch("/api/admin/auth/mfa/verify", {
        method: "POST",
        body: JSON.stringify({ mfaToken, code: otpCode }),
        skipAutoRedirect: true,
      });
      router.push("/");
    } catch (err) {
      setError(err instanceof ClientApiError ? err.message : "MFA verification failed");
    } finally {
      setLoading(false);
    }
  }

  async function handleReset(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      await adminFetch("/api/admin/auth/reset-password", {
        method: "POST",
        body: JSON.stringify({ token: resetToken, newPassword }),
        skipAutoRedirect: true,
      });
      setInfo("Password reset complete. You can now sign in.");
      setMode("login");
      setPassword("");
    } catch (err) {
      setError(err instanceof ClientApiError ? err.message : "Password reset failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[var(--dx-bg-primary)] flex items-center justify-center p-4">
      <div className="w-full max-w-md space-y-4">
        <div className="flex items-center justify-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--dx-lime)] text-[var(--dx-on-lime)] font-bold text-base">
            DX
          </div>
          <div>
            <h1 className="text-lg font-semibold text-[var(--dx-text-primary)]">
              DukaanX Super Admin
            </h1>
            <p className="text-xs text-[var(--dx-text-secondary)]">
              Private Platform Operations Console
            </p>
          </div>
        </div>

        <Card className="p-6">
          <div className="flex items-center gap-2 rounded-lg border border-[var(--dx-border)] bg-[var(--dx-card-secondary)] px-3 py-2 text-[11px] text-[var(--dx-text-secondary)] mb-4">
            <ShieldAlert className="h-3.5 w-3.5 text-[var(--dx-yellow-text)] shrink-0" />
            <span>Authorized DukaanX administrators only. All login attempts are logged.</span>
          </div>

          {error && (
            <div className="mb-4">
              <ErrorBanner message={error} />
            </div>
          )}

          {info && (
            <div className="mb-4 rounded-lg border border-[var(--dx-success-border)] bg-[var(--dx-success-bg)] px-3.5 py-2.5 text-xs text-[var(--dx-success-text)]">
              {info}
            </div>
          )}

          {mode === "login" && (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[var(--dx-text-secondary)] mb-1">
                  Administrator Email
                </label>
                <Input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@dukaanx.in"
                  autoComplete="email"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--dx-text-secondary)] mb-1">
                  Password
                </label>
                <Input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  autoComplete="current-password"
                />
              </div>
              <Button type="submit" disabled={loading} className="w-full">
                <Lock className="h-3.5 w-3.5" />
                <span>{loading ? "Signing in..." : "Sign in with Password"}</span>
              </Button>
              <div className="flex items-center justify-between pt-1 text-[11px] text-[var(--dx-text-muted)]">
                <span>Protected by optional Authenticator TOTP MFA</span>
                <span>Public registration disabled</span>
              </div>
            </form>
          )}

          {mode === "mfa_totp" && (
            <form onSubmit={handleTotpVerify} className="space-y-4">
              <div className="text-xs text-[var(--dx-text-secondary)]">
                Enter the 6-digit verification code from your authenticator app.
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--dx-text-secondary)] mb-1">
                  6-Digit Authenticator Code
                </label>
                <Input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  required
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ""))}
                  placeholder="123456"
                />
              </div>
              <Button type="submit" disabled={loading} className="w-full">
                <KeyRound className="h-3.5 w-3.5" />
                <span>{loading ? "Verifying..." : "Verify & Continue"}</span>
              </Button>
              <button
                type="button"
                onClick={() => setMode("login")}
                className="w-full text-center text-xs text-[var(--dx-text-secondary)] hover:text-[var(--dx-text-primary)] cursor-pointer"
              >
                Back to password login
              </button>
            </form>
          )}

          {mode === "reset" && (
            <form onSubmit={handleReset} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[var(--dx-text-secondary)] mb-1">
                  Reset Token
                </label>
                <Input
                  type="text"
                  required
                  value={resetToken}
                  onChange={(e) => setResetToken(e.target.value)}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--dx-text-secondary)] mb-1">
                  New Password (min 8 characters)
                </label>
                <Input
                  type="password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                />
              </div>
              <Button type="submit" disabled={loading} className="w-full">
                {loading ? "Resetting..." : "Set New Password"}
              </Button>
            </form>
          )}
        </Card>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[var(--dx-bg-primary)]" />}>
      <LoginFormInner />
    </Suspense>
  );
}
