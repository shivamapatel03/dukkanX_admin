"use client";

import React, { useState, useEffect, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Lock, ShieldAlert, KeyRound, Mail } from "lucide-react";
import { adminFetch, ClientApiError } from "@/lib/admin-client";
import { Button, Card, ErrorBanner, Input } from "@/components/ui/primitives";

function LoginFormInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const resetTokenFromUrl = searchParams.get("resetToken") || "";

  const [mode, setMode] = useState<
    "login" | "mfa_totp" | "mfa_email_otp" | "email_otp_request" | "email_otp_verify" | "forgot" | "reset"
  >(resetTokenFromUrl ? "reset" : "login");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [mfaToken, setMfaToken] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [maskedEmail, setMaskedEmail] = useState("");
  const [resetPurpose, setResetPurpose] = useState(false);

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
        mfaType?: "totp" | "email_otp";
        mfaToken?: string;
        maskedEmail?: string;
      }>("/api/admin/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
        skipAutoRedirect: true,
      });

      if (res.mfaRequired && res.mfaToken) {
        setMfaToken(res.mfaToken);
        setOtpCode("");
        if (res.mfaType === "email_otp") {
          setMaskedEmail(res.maskedEmail || email);
          setInfo(`A 6-digit verification OTP was sent to ${res.maskedEmail || email}.`);
          setMode("mfa_email_otp");
        } else {
          setMode("mfa_totp");
        }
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

  async function handleSendEmailOtp(e?: React.FormEvent, purpose: "login" | "mfa_2fa" | "reset_password" = "login") {
    if (e) e.preventDefault();
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      const res = await adminFetch<{ maskedEmail: string; provider: string }>(
        "/api/admin/auth/email-otp/send",
        {
          method: "POST",
          body: JSON.stringify({ email, purpose }),
          skipAutoRedirect: true,
        }
      );
      setMaskedEmail(res.maskedEmail);
      setOtpCode("");
      setInfo(
        `6-digit OTP sent to ${res.maskedEmail}${res.provider === "console-dev" ? " (logged in server console until SMTP_USER is set)" : ""}.`
      );
      if (purpose === "login" || purpose === "reset_password") {
        setResetPurpose(purpose === "reset_password");
        setMode("email_otp_verify");
      }
    } catch (err) {
      setError(err instanceof ClientApiError ? err.message : "Failed to send Email OTP");
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyEmailOtp(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const purpose =
        mode === "mfa_email_otp" ? "mfa_2fa" : resetPurpose ? "reset_password" : "login";

      const res = await adminFetch<{ resetToken?: string }>(
        "/api/admin/auth/email-otp/verify",
        {
          method: "POST",
          body: JSON.stringify({
            ...(mode === "mfa_email_otp" ? { mfaToken } : { email }),
            code: otpCode,
            purpose,
          }),
          skipAutoRedirect: true,
        }
      );

      if (purpose === "reset_password" && res.resetToken) {
        setResetToken(res.resetToken);
        setInfo("OTP verified. Enter your new administrator password.");
        setMode("reset");
      } else {
        router.push("/");
      }
    } catch (err) {
      setError(err instanceof ClientApiError ? err.message : "Email OTP verification failed");
    } finally {
      setLoading(false);
    }
  }

  async function handleForgot(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setLoading(true);
    try {
      const res = await adminFetch<{ message: string }>("/api/admin/auth/forgot-password", {
        method: "POST",
        body: JSON.stringify({ email }),
        skipAutoRedirect: true,
      });
      setInfo(res.message);
    } catch (err) {
      setError(err instanceof ClientApiError ? err.message : "Failed to request reset");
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
              <Button
                type="button"
                variant="outline"
                className="w-full"
                onClick={() => {
                  setError(null);
                  setInfo(null);
                  setResetPurpose(false);
                  setMode("email_otp_request");
                }}
              >
                <Mail className="h-3.5 w-3.5" />
                <span>Sign in with Email OTP</span>
              </Button>
              <div className="flex items-center justify-between pt-1 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setInfo(null);
                    setMode("forgot");
                  }}
                  className="text-[var(--dx-text-secondary)] hover:text-[var(--dx-lime-text)] cursor-pointer"
                >
                  Forgot password?
                </button>
                <span className="text-[11px] text-[var(--dx-text-muted)]">
                  Public registration disabled
                </span>
              </div>
            </form>
          )}

          {mode === "email_otp_request" && (
            <form onSubmit={(e) => handleSendEmailOtp(e, "login")} className="space-y-4">
              <div className="text-xs text-[var(--dx-text-secondary)]">
                Enter your administrator email address to receive a one-time 6-digit login code.
              </div>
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
                />
              </div>
              <Button type="submit" disabled={loading} className="w-full">
                <Mail className="h-3.5 w-3.5" />
                <span>{loading ? "Sending OTP..." : "Send 6-Digit Email OTP"}</span>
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

          {(mode === "mfa_email_otp" || mode === "email_otp_verify") && (
            <form onSubmit={handleVerifyEmailOtp} className="space-y-4">
              <div className="text-xs text-[var(--dx-text-secondary)]">
                Enter the 6-digit Email OTP sent to{" "}
                <strong className="text-[var(--dx-text-primary)]">{maskedEmail || email}</strong>.
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--dx-text-secondary)] mb-1">
                  6-Digit Email OTP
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
                <span>{loading ? "Verifying..." : "Verify Email OTP"}</span>
              </Button>
              <div className="flex items-center justify-between text-xs">
                <button
                  type="button"
                  disabled={loading}
                  onClick={() =>
                    handleSendEmailOtp(
                      undefined,
                      mode === "mfa_email_otp"
                        ? "mfa_2fa"
                        : resetPurpose
                          ? "reset_password"
                          : "login"
                    )
                  }
                  className="text-[var(--dx-lime-text)] hover:underline cursor-pointer"
                >
                  Resend Email OTP
                </button>
                <button
                  type="button"
                  onClick={() => setMode("login")}
                  className="text-[var(--dx-text-secondary)] hover:text-[var(--dx-text-primary)] cursor-pointer"
                >
                  Back to sign in
                </button>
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

          {mode === "forgot" && (
            <form onSubmit={handleForgot} className="space-y-4">
              <div className="text-xs text-[var(--dx-text-secondary)]">
                Reset your administrator password via Email OTP or reset link.
              </div>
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
                />
              </div>
              <Button
                type="button"
                disabled={loading || !email}
                onClick={(e) => handleSendEmailOtp(e, "reset_password")}
                className="w-full"
              >
                <Mail className="h-3.5 w-3.5" />
                <span>{loading ? "Sending..." : "Reset with 6-Digit Email OTP"}</span>
              </Button>
              <Button type="submit" variant="outline" disabled={loading} className="w-full">
                Send Password Reset Link Instead
              </Button>
              <button
                type="button"
                onClick={() => setMode("login")}
                className="w-full text-center text-xs text-[var(--dx-text-secondary)] hover:text-[var(--dx-text-primary)] cursor-pointer"
              >
                Back to sign in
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
