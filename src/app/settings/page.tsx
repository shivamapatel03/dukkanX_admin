"use client";

import React, { useEffect, useState, useCallback } from "react";
import { KeyRound, Mail, Moon, Send, ShieldCheck, Sun, UserPlus } from "lucide-react";
import { AdminShell } from "@/components/layout/AdminShell";
import { useTheme } from "@/components/theme/ThemeProvider";
import { formatDateTime } from "@/lib/utils";
import {
  Button,
  Card,
  ErrorBanner,
  Input,
  LoadingState,
  Modal,
  PageHeader,
  Select,
  StatusBadge,
  Textarea,
} from "@/components/ui/primitives";
import { adminFetch, ClientApiError, type AdminProfile } from "@/lib/admin-client";

interface SettingsPayload {
  config: {
    latestAppVersion: string;
    latestVersionCode: number;
    minSupportedVersion: string;
    minSupportedVersionCode: number;
    forceUpdate: boolean;
    updateAvailable: boolean;
    updateMessage: string;
    maintenanceMode: boolean;
    maintenanceNotice: string;
    playStoreUrl: string;
    supportEmail: string;
    supportPhone: string;
    supportWhatsapp: string;
    privacyPolicy: string;
    termsAndConditions: string;
  };
  integrations: {
    neonDatabase: { configured: boolean };
    razorpay: { configured: boolean; webhookConfigured: boolean; mode: string; keyIdPrefix: string | null };
    fcm: { configured: boolean; projectId: string | null };
    otp: { provider: string; configured: boolean };
    email: { configured: boolean; host: string | null };
  };
}

interface AdminUserItem {
  id: string;
  email: string;
  fullName: string;
  isActive: boolean;
  mfaEnabled: boolean;
  roleSlug: string;
  roleName: string;
}

export default function SettingsPage() {
  const { theme, setTheme } = useTheme();
  const [admin, setAdmin] = useState<AdminProfile | null>(null);
  const [settings, setSettings] = useState<SettingsPayload | null>(null);
  const [adminUsers, setAdminUsers] = useState<AdminUserItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  // App Version & Support Form
  const [latestVer, setLatestVer] = useState("1.0.0");
  const [latestCode, setLatestCode] = useState("1");
  const [minVer, setMinVer] = useState("1.0.0");
  const [minCode, setMinCode] = useState("1");
  const [forceUpdate, setForceUpdate] = useState(false);
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [updateMsg, setUpdateMsg] = useState("");
  const [maintMode, setMaintMode] = useState(false);
  const [maintMsg, setMaintMsg] = useState("");
  const [supportEmail, setSupportEmail] = useState("");
  const [supportPhone, setSupportPhone] = useState("");
  const [privacyPolicy, setPrivacyPolicy] = useState("");
  const [terms, setTerms] = useState("");

  // Password change
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");

  // MFA Setup
  const [mfaModal, setMfaModal] = useState(false);
  const [mfaSecret, setMfaSecret] = useState("");
  const [mfaQr, setMfaQr] = useState("");
  const [mfaCode, setMfaCode] = useState("");

  // Create Admin
  const [newAdminOpen, setNewAdminOpen] = useState(false);
  const [newAdminName, setNewAdminName] = useState("");
  const [newAdminEmail, setNewAdminEmail] = useState("");
  const [newAdminPassword, setNewAdminPassword] = useState("");
  const [newAdminRole, setNewAdminRole] = useState("support_admin");

  // Email & OTP Monitoring + Test
  const [testEmailTo, setTestEmailTo] = useState("");
  const [emailLogs, setEmailLogs] = useState<
    { id: string; recipientEmail: string; subject: string; purpose: string; provider: string; status: string; createdAt: string }[]
  >([]);
  const [adminOtpLogs, setAdminOtpLogs] = useState<
    { id: string; maskedEmail: string; purpose: string; attempts: number; verifiedAt: string | null; createdAt: string }[]
  >([]);
  const [mobileOtpLogs, setMobileOtpLogs] = useState<
    { id: string; channel?: string; maskedMobile: string; purpose: string; attempts: number; resendCount: number; verified: boolean; createdAt: string }[]
  >([]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [meRes, settingsRes, otpLogsRes] = await Promise.all([
        adminFetch<{ admin: AdminProfile }>("/api/admin/auth/me"),
        adminFetch<SettingsPayload>("/api/admin/settings"),
        adminFetch<{
          emailLogs: typeof emailLogs;
          adminEmailOtps: typeof adminOtpLogs;
          mobileOtpVerifications: typeof mobileOtpLogs;
        }>("/api/admin/email-otp-logs"),
      ]);

      setAdmin(meRes.admin);
      setSettings(settingsRes);
      setEmailLogs(otpLogsRes.emailLogs);
      setAdminOtpLogs(otpLogsRes.adminEmailOtps);
      setMobileOtpLogs(otpLogsRes.mobileOtpVerifications);
      if (!testEmailTo) setTestEmailTo(meRes.admin.email);

      const c = settingsRes.config;
      setLatestVer(c.latestAppVersion);
      setLatestCode(String(c.latestVersionCode));
      setMinVer(c.minSupportedVersion);
      setMinCode(String(c.minSupportedVersionCode));
      setForceUpdate(c.forceUpdate);
      setUpdateAvailable(c.updateAvailable);
      setUpdateMsg(c.updateMessage);
      setMaintMode(c.maintenanceMode);
      setMaintMsg(c.maintenanceNotice);
      setSupportEmail(c.supportEmail);
      setSupportPhone(c.supportPhone);
      setPrivacyPolicy(c.privacyPolicy);
      setTerms(c.termsAndConditions);

      if (meRes.admin.roleSlug === "super_admin") {
        const usersRes = await adminFetch<{ users: AdminUserItem[] }>("/api/admin/users");
        setAdminUsers(usersRes.users);
      }
    } catch (err) {
      setError(err instanceof ClientApiError ? err.message : "Failed to load settings");
    } finally {
      setLoading(false);
    }
  }, [testEmailTo]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function savePlatformConfig(e: React.FormEvent) {
    e.preventDefault();
    setSavedMsg(null);
    setError(null);
    try {
      await adminFetch("/api/admin/settings", {
        method: "PATCH",
        body: JSON.stringify({
          latestAppVersion: latestVer,
          latestVersionCode: Number(latestCode),
          minSupportedVersion: minVer,
          minSupportedVersionCode: Number(minCode),
          forceUpdate,
          updateAvailable,
          updateMessage: updateMsg,
          maintenanceMode: maintMode,
          maintenanceNotice: maintMsg,
          supportEmail,
          supportPhone,
          privacyPolicy,
          termsAndConditions: terms,
        }),
      });
      setSavedMsg("Platform configuration saved.");
      await loadAll();
    } catch (err) {
      setError(err instanceof ClientApiError ? err.message : "Failed to save configuration");
    }
  }

  async function changePassword(e: React.FormEvent) {
    e.preventDefault();
    setSavedMsg(null);
    setError(null);
    try {
      await adminFetch("/api/admin/auth/change-password", {
        method: "POST",
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword("");
      setNewPassword("");
      setSavedMsg("Administrator password updated.");
    } catch (err) {
      setError(err instanceof ClientApiError ? err.message : "Failed to change password");
    }
  }

  async function openMfaSetup() {
    try {
      const res = await adminFetch<{ secretBase32: string; qrDataUrl: string }>(
        "/api/admin/auth/mfa/setup"
      );
      setMfaSecret(res.secretBase32);
      setMfaQr(res.qrDataUrl);
      setMfaModal(true);
    } catch (err) {
      setError(err instanceof ClientApiError ? err.message : "Failed to initialize MFA");
    }
  }

  async function enableMfa(e: React.FormEvent) {
    e.preventDefault();
    try {
      await adminFetch("/api/admin/auth/mfa/setup", {
        method: "POST",
        body: JSON.stringify({ secret: mfaSecret, code: mfaCode }),
      });
      setMfaModal(false);
      setMfaCode("");
      await loadAll();
    } catch (err) {
      setError(err instanceof ClientApiError ? err.message : "Invalid MFA code");
    }
  }

  async function disableMfa() {
    if (!window.confirm("Disable MFA on your administrator account?")) return;
    try {
      await adminFetch("/api/admin/auth/mfa/setup", { method: "DELETE" });
      await loadAll();
    } catch (err) {
      setError(err instanceof ClientApiError ? err.message : "Failed to disable MFA");
    }
  }

  async function toggleEmailOtp() {
    if (!admin) return;
    setError(null);
    setSavedMsg(null);
    try {
      const next = !admin.emailOtpEnabled;
      await adminFetch("/api/admin/auth/email-otp/toggle", {
        method: "POST",
        body: JSON.stringify({ enabled: next }),
      });
      setSavedMsg(`Email OTP 2FA ${next ? "enabled" : "disabled"} for your administrator account.`);
      await loadAll();
    } catch (err) {
      setError(err instanceof ClientApiError ? err.message : "Failed to update Email OTP setting");
    }
  }

  async function sendTestEmail(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSavedMsg(null);
    try {
      const res = await adminFetch<{ sent: boolean; provider: string }>("/api/admin/email-otp-logs", {
        method: "POST",
        body: JSON.stringify({ to: testEmailTo }),
      });
      setSavedMsg(
        `Test email dispatched to ${testEmailTo} via ${res.provider}.`
      );
      await loadAll();
    } catch (err) {
      setError(err instanceof ClientApiError ? err.message : "Failed to send test email");
    }
  }

  async function createAdminUser(e: React.FormEvent) {
    e.preventDefault();
    try {
      await adminFetch("/api/admin/users", {
        method: "POST",
        body: JSON.stringify({
          fullName: newAdminName,
          email: newAdminEmail,
          password: newAdminPassword,
          roleSlug: newAdminRole,
        }),
      });
      setNewAdminOpen(false);
      setNewAdminName("");
      setNewAdminEmail("");
      setNewAdminPassword("");
      await loadAll();
    } catch (err) {
      setError(err instanceof ClientApiError ? err.message : "Failed to create admin user");
    }
  }

  return (
    <AdminShell>
      <PageHeader
        title="Admin Settings"
        subtitle="Appearance theme, security, MFA, administrator roles, Android versioning, and masked provider status"
      />

      {error && <ErrorBanner message={error} />}
      {savedMsg && (
        <div className="rounded-lg border border-[var(--dx-success-border)] bg-[var(--dx-success-bg)] px-3.5 py-2.5 text-xs text-[var(--dx-success-text)]">
          {savedMsg}
        </div>
      )}

      {/* Appearance & Theme Switcher */}
      <Card>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
          <div>
            <h2 className="text-sm font-semibold text-[var(--dx-text-primary)]">
              Dashboard Appearance
            </h2>
            <p className="text-[11px] text-[var(--dx-text-secondary)]">
              Switch between DukaanX Dark Mode and Light Mode (saved per browser)
            </p>
          </div>
          <StatusBadge status={theme === "light" ? "active" : "verified"} />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => setTheme("dark")}
            className={`flex items-center justify-between rounded-xl border p-3.5 text-left transition-colors cursor-pointer ${
              theme === "dark"
                ? "border-[var(--dx-lime)] bg-[var(--dx-card-secondary)]"
                : "border-[var(--dx-border)] bg-[var(--dx-card-secondary)] hover:border-[var(--dx-border-hover)]"
            }`}
          >
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#050900] border border-[#303030] text-[#A3F45B]">
                <Moon className="h-4 w-4" />
              </div>
              <div>
                <div className="text-xs font-semibold text-[var(--dx-text-primary)]">
                  DukaanX Dark Mode
                </div>
                <div className="text-[11px] text-[var(--dx-text-secondary)]">
                  #050900 obsidian canvas · #A3F45B neon lime
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <span className="h-3.5 w-3.5 rounded-full bg-[#050900] border border-[#303030]" />
              <span className="h-3.5 w-3.5 rounded-full bg-[#202020] border border-[#303030]" />
              <span className="h-3.5 w-3.5 rounded-full bg-[#A3F45B]" />
              <span className="h-3.5 w-3.5 rounded-full bg-[#FFE94A]" />
            </div>
          </button>

          <button
            type="button"
            onClick={() => setTheme("light")}
            className={`flex items-center justify-between rounded-xl border p-3.5 text-left transition-colors cursor-pointer ${
              theme === "light"
                ? "border-[var(--dx-lime-text)] bg-[var(--dx-card-secondary)]"
                : "border-[var(--dx-border)] bg-[var(--dx-card-secondary)] hover:border-[var(--dx-border-hover)]"
            }`}
          >
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#F6F8F3] border border-[#D4DDD0] text-[#276800]">
                <Sun className="h-4 w-4" />
              </div>
              <div>
                <div className="text-xs font-semibold text-[var(--dx-text-primary)]">
                  DukaanX Light Mode
                </div>
                <div className="text-[11px] text-[var(--dx-text-secondary)]">
                  #F6F8F3 sage-white · #FFFFFF cards · crisp ink
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <span className="h-3.5 w-3.5 rounded-full bg-[#F6F8F3] border border-[#D4DDD0]" />
              <span className="h-3.5 w-3.5 rounded-full bg-[#FFFFFF] border border-[#D4DDD0]" />
              <span className="h-3.5 w-3.5 rounded-full bg-[#A3F45B] border border-[#B6DF8F]" />
              <span className="h-3.5 w-3.5 rounded-full bg-[#276800]" />
            </div>
          </button>
        </div>
      </Card>

      {loading && !settings ? (
        <LoadingState label="Loading settings..." />
      ) : settings ? (
        <div className="space-y-4">
          {/* Provider Integration Health (Masked — zero secrets exposed) */}
          <Card>
            <h2 className="text-sm font-semibold text-[var(--dx-text-primary)] mb-3">
              Backend Integration Status (Secrets Protected Server-Side)
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 text-xs">
              <div className="rounded-lg border border-[var(--dx-border)] bg-[var(--dx-card-secondary)] p-3">
                <div className="text-[var(--dx-text-secondary)]">Neon PostgreSQL</div>
                <div className="mt-1.5">
                  <StatusBadge
                    status={settings.integrations.neonDatabase.configured ? "configured" : "pending"}
                  />
                </div>
              </div>
              <div className="rounded-lg border border-[var(--dx-border)] bg-[var(--dx-card-secondary)] p-3">
                <div className="text-[var(--dx-text-secondary)]">
                  Razorpay ({settings.integrations.razorpay.mode})
                </div>
                <div className="mt-1.5 flex items-center gap-1.5">
                  <StatusBadge
                    status={settings.integrations.razorpay.configured ? "configured" : "pending"}
                  />
                </div>
              </div>
              <div className="rounded-lg border border-[var(--dx-border)] bg-[var(--dx-card-secondary)] p-3">
                <div className="text-[var(--dx-text-secondary)]">Firebase FCM</div>
                <div className="mt-1.5">
                  <StatusBadge
                    status={settings.integrations.fcm.configured ? "configured" : "pending"}
                  />
                </div>
              </div>
              <div className="rounded-lg border border-[var(--dx-border)] bg-[var(--dx-card-secondary)] p-3">
                <div className="text-[var(--dx-text-secondary)]">
                  OTP ({settings.integrations.otp.provider})
                </div>
                <div className="mt-1.5">
                  <StatusBadge
                    status={settings.integrations.otp.configured ? "configured" : "pending"}
                  />
                </div>
              </div>
              <div className="rounded-lg border border-[var(--dx-border)] bg-[var(--dx-card-secondary)] p-3">
                <div className="text-[var(--dx-text-secondary)]">Transactional SMTP</div>
                <div className="mt-1.5">
                  <StatusBadge
                    status={settings.integrations.email.configured ? "configured" : "pending"}
                  />
                </div>
              </div>
            </div>
          </Card>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Admin Profile & Password & MFA */}
            <Card className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--dx-border)] pb-3">
                <div>
                  <h2 className="text-sm font-semibold text-[var(--dx-text-primary)]">
                    Your Administrator Profile
                  </h2>
                  <p className="text-xs text-[var(--dx-text-secondary)]">
                    {admin?.fullName} · {admin?.email} ({admin?.roleName})
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <Button
                    size="sm"
                    variant={admin?.emailOtpEnabled ? "danger" : "outline"}
                    onClick={toggleEmailOtp}
                  >
                    <Mail className="h-3.5 w-3.5" />
                    <span>{admin?.emailOtpEnabled ? "Disable Email OTP" : "Enable Email OTP 2FA"}</span>
                  </Button>
                  {admin?.mfaEnabled ? (
                    <Button size="sm" variant="danger" onClick={disableMfa}>
                      Disable TOTP MFA
                    </Button>
                  ) : (
                    <Button size="sm" variant="secondary" onClick={openMfaSetup}>
                      <KeyRound className="h-3.5 w-3.5" /> Enable TOTP MFA
                    </Button>
                  )}
                </div>
              </div>

              <form onSubmit={changePassword} className="space-y-3">
                <h3 className="text-xs font-semibold uppercase text-[var(--dx-text-secondary)]">
                  Change Password
                </h3>
                <Input
                  type="password"
                  required
                  placeholder="Current password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                />
                <Input
                  type="password"
                  required
                  minLength={8}
                  placeholder="New password (min 8 chars)"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                />
                <Button type="submit" size="sm">Update Password</Button>
              </form>
            </Card>

            {/* Super Admin User & Role Management */}
            {admin?.roleSlug === "super_admin" && (
              <Card>
                <div className="flex items-center justify-between mb-3">
                  <div>
                    <h2 className="text-sm font-semibold text-[var(--dx-text-primary)]">
                      Administrator Accounts
                    </h2>
                    <p className="text-[11px] text-[var(--dx-text-secondary)]">
                      Role-based access (Super, Support, Finance, Marketing)
                    </p>
                  </div>
                  <Button size="sm" onClick={() => setNewAdminOpen(true)}>
                    <UserPlus className="h-3.5 w-3.5" /> Add Admin
                  </Button>
                </div>
                <div className="space-y-2">
                  {adminUsers.map((u) => (
                    <div
                      key={u.id}
                      className="flex items-center justify-between rounded-lg border border-[var(--dx-border)] bg-[var(--dx-card-secondary)] px-3 py-2 text-xs"
                    >
                      <div>
                        <div className="font-medium text-[var(--dx-text-primary)]">
                          {u.fullName}
                        </div>
                        <div className="text-[11px] text-[var(--dx-text-secondary)]">
                          {u.email} · {u.roleName}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {u.mfaEnabled && (
                          <span className="text-[10px] text-[var(--dx-lime-text)] flex items-center gap-0.5">
                            <ShieldCheck className="h-3 w-3" /> MFA
                          </span>
                        )}
                        <StatusBadge status={u.isActive ? "active" : "suspended"} />
                      </div>
                    </div>
                  ))}
                </div>
              </Card>
            )}
          </div>

          {/* Email & OTP Database Audit Logs + Test SMTP */}
          <Card className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-[var(--dx-text-primary)]">
                  Email Delivery & OTP Verification Database Logs
                </h2>
                <p className="text-[11px] text-[var(--dx-text-secondary)]">
                  Stored in Neon PostgreSQL (`email_delivery_logs`, `admin_email_otps`, `otp_verifications`). Raw OTP codes are hashed and never displayed.
                </p>
              </div>
              {admin?.roleSlug === "super_admin" && (
                <form onSubmit={sendTestEmail} className="flex items-center gap-2">
                  <Input
                    type="email"
                    required
                    value={testEmailTo}
                    onChange={(e) => setTestEmailTo(e.target.value)}
                    placeholder="Test email recipient..."
                    className="w-56"
                  />
                  <Button type="submit" size="sm" variant="outline">
                    <Send className="h-3.5 w-3.5" /> Test Email
                  </Button>
                </form>
              )}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 text-xs">
              <div className="rounded-lg border border-[var(--dx-border)] bg-[var(--dx-card-secondary)] p-3 space-y-2">
                <div className="font-semibold text-[var(--dx-text-primary)]">Recent Email Deliveries</div>
                {emailLogs.length === 0 ? (
                  <p className="text-[var(--dx-text-secondary)]">No emails sent yet.</p>
                ) : (
                  <div className="space-y-1.5 max-h-48 overflow-y-auto">
                    {emailLogs.map((l) => (
                      <div key={l.id} className="flex items-center justify-between gap-2 border-b border-[var(--dx-border)] pb-1.5 last:border-0">
                        <div className="min-w-0">
                          <div className="truncate font-medium text-[var(--dx-text-primary)]">{l.recipientEmail}</div>
                          <div className="truncate text-[10px] text-[var(--dx-text-secondary)]">
                            {l.purpose} · {l.provider} · {formatDateTime(l.createdAt)}
                          </div>
                        </div>
                        <StatusBadge status={l.status} />
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-lg border border-[var(--dx-border)] bg-[var(--dx-card-secondary)] p-3 space-y-2">
                <div className="font-semibold text-[var(--dx-text-primary)]">Admin Email OTPs</div>
                {adminOtpLogs.length === 0 ? (
                  <p className="text-[var(--dx-text-secondary)]">No admin email OTPs yet.</p>
                ) : (
                  <div className="space-y-1.5 max-h-48 overflow-y-auto">
                    {adminOtpLogs.map((o) => (
                      <div key={o.id} className="flex items-center justify-between gap-2 border-b border-[var(--dx-border)] pb-1.5 last:border-0">
                        <div className="min-w-0">
                          <div className="truncate font-medium text-[var(--dx-text-primary)]">{o.maskedEmail}</div>
                          <div className="text-[10px] text-[var(--dx-text-secondary)]">
                            {o.purpose} · attempts: {o.attempts} · {formatDateTime(o.createdAt)}
                          </div>
                        </div>
                        <StatusBadge status={o.verifiedAt ? "verified" : "pending"} />
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-lg border border-[var(--dx-border)] bg-[var(--dx-card-secondary)] p-3 space-y-2">
                <div className="font-semibold text-[var(--dx-text-primary)]">Owner Email &amp; Mobile OTPs</div>
                {mobileOtpLogs.length === 0 ? (
                  <p className="text-[var(--dx-text-secondary)]">No owner OTPs yet.</p>
                ) : (
                  <div className="space-y-1.5 max-h-48 overflow-y-auto">
                    {mobileOtpLogs.map((m) => (
                      <div key={m.id} className="flex items-center justify-between gap-2 border-b border-[var(--dx-border)] pb-1.5 last:border-0">
                        <div className="min-w-0">
                          <div className="truncate font-medium text-[var(--dx-text-primary)]">{m.maskedMobile}</div>
                          <div className="text-[10px] text-[var(--dx-text-secondary)]">
                            {m.channel || "mobile"} · attempts: {m.attempts} · resends: {m.resendCount} · {formatDateTime(m.createdAt)}
                          </div>
                        </div>
                        <StatusBadge status={m.verified ? "verified" : "pending"} />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </Card>

          {/* App Version, Maintenance, Support & Legal Policies */}
          <Card>
            <h2 className="text-sm font-semibold text-[var(--dx-text-primary)] mb-3">
              Android Application Version, Maintenance & Legal Policies
            </h2>
            <form onSubmit={savePlatformConfig} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs text-[var(--dx-text-secondary)] mb-1">
                    Latest App Version
                  </label>
                  <Input value={latestVer} onChange={(e) => setLatestVer(e.target.value)} />
                </div>
                <div>
                  <label className="block text-xs text-[var(--dx-text-secondary)] mb-1">
                    Latest Version Code
                  </label>
                  <Input type="number" value={latestCode} onChange={(e) => setLatestCode(e.target.value)} />
                </div>
                <div>
                  <label className="block text-xs text-[var(--dx-text-secondary)] mb-1">
                    Min Supported Version
                  </label>
                  <Input value={minVer} onChange={(e) => setMinVer(e.target.value)} />
                </div>
                <div>
                  <label className="block text-xs text-[var(--dx-text-secondary)] mb-1">
                    Min Version Code
                  </label>
                  <Input type="number" value={minCode} onChange={(e) => setMinCode(e.target.value)} />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="flex items-center gap-2 rounded-lg border border-[var(--dx-border)] bg-[var(--dx-card-secondary)] px-3 py-2 text-xs text-[var(--dx-text-primary)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={updateAvailable}
                    onChange={(e) => setUpdateAvailable(e.target.checked)}
                    className="accent-[#A3F45B]"
                  />
                  <span>Optional Update Available</span>
                </label>
                <label className="flex items-center gap-2 rounded-lg border border-[var(--dx-border)] bg-[var(--dx-card-secondary)] px-3 py-2 text-xs text-[var(--dx-text-primary)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={forceUpdate}
                    onChange={(e) => setForceUpdate(e.target.checked)}
                    className="accent-[#FFE94A]"
                  />
                  <span>Force Critical Update</span>
                </label>
                <label className="flex items-center gap-2 rounded-lg border border-[var(--dx-border)] bg-[var(--dx-card-secondary)] px-3 py-2 text-xs text-[var(--dx-text-primary)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={maintMode}
                    onChange={(e) => setMaintMode(e.target.checked)}
                    className="accent-[#FF6B6B]"
                  />
                  <span>Backend Maintenance Notice</span>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-[var(--dx-text-secondary)] mb-1">
                    Update Message
                  </label>
                  <Input value={updateMsg} onChange={(e) => setUpdateMsg(e.target.value)} />
                </div>
                <div>
                  <label className="block text-xs text-[var(--dx-text-secondary)] mb-1">
                    Maintenance Notice
                  </label>
                  <Input value={maintMsg} onChange={(e) => setMaintMsg(e.target.value)} />
                </div>
                <div>
                  <label className="block text-xs text-[var(--dx-text-secondary)] mb-1">
                    Support Email
                  </label>
                  <Input value={supportEmail} onChange={(e) => setSupportEmail(e.target.value)} />
                </div>
                <div>
                  <label className="block text-xs text-[var(--dx-text-secondary)] mb-1">
                    Support Phone
                  </label>
                  <Input value={supportPhone} onChange={(e) => setSupportPhone(e.target.value)} />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-[var(--dx-text-secondary)] mb-1">
                    Privacy Policy
                  </label>
                  <Textarea rows={4} value={privacyPolicy} onChange={(e) => setPrivacyPolicy(e.target.value)} />
                </div>
                <div>
                  <label className="block text-xs text-[var(--dx-text-secondary)] mb-1">
                    Terms & Conditions
                  </label>
                  <Textarea rows={4} value={terms} onChange={(e) => setTerms(e.target.value)} />
                </div>
              </div>

              <div className="flex justify-end">
                <Button type="submit">Save Configuration</Button>
              </div>
            </form>
          </Card>
        </div>
      ) : null}

      {/* MFA Modal */}
      <Modal open={mfaModal} onClose={() => setMfaModal(false)} title="Setup Authenticator MFA">
        <form onSubmit={enableMfa} className="space-y-3 text-xs">
          <p className="text-[var(--dx-text-secondary)]">
            Scan this QR code with Google Authenticator or Authy, then enter the 6-digit code below.
          </p>
          {mfaQr && (
            <div className="flex justify-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={mfaQr}
                alt="MFA QR Code"
                className="h-44 w-44 rounded-lg border border-[var(--dx-border)]"
              />
            </div>
          )}
          <div className="rounded border border-[var(--dx-border)] bg-[var(--dx-card-secondary)] p-2 font-mono text-[11px] text-[var(--dx-lime-text)] break-all">
            Secret: {mfaSecret}
          </div>
          <Input
            required
            maxLength={6}
            value={mfaCode}
            onChange={(e) => setMfaCode(e.target.value.replace(/\D/g, ""))}
            placeholder="Enter 6-digit code"
          />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setMfaModal(false)}>Cancel</Button>
            <Button type="submit">Verify & Enable MFA</Button>
          </div>
        </form>
      </Modal>

      {/* Add Admin Modal */}
      <Modal open={newAdminOpen} onClose={() => setNewAdminOpen(false)} title="Add Administrator">
        <form onSubmit={createAdminUser} className="space-y-3">
          <div>
            <label className="block text-xs text-[var(--dx-text-secondary)] mb-1">Full Name</label>
            <Input required value={newAdminName} onChange={(e) => setNewAdminName(e.target.value)} />
          </div>
          <div>
            <label className="block text-xs text-[var(--dx-text-secondary)] mb-1">Email</label>
            <Input type="email" required value={newAdminEmail} onChange={(e) => setNewAdminEmail(e.target.value)} />
          </div>
          <div>
            <label className="block text-xs text-[var(--dx-text-secondary)] mb-1">Password</label>
            <Input type="password" required minLength={8} value={newAdminPassword} onChange={(e) => setNewAdminPassword(e.target.value)} />
          </div>
          <div>
            <label className="block text-xs text-[var(--dx-text-secondary)] mb-1">Role</label>
            <Select value={newAdminRole} onChange={(e) => setNewAdminRole(e.target.value)}>
              <option value="support_admin">Support Admin</option>
              <option value="finance_admin">Finance Admin</option>
              <option value="marketing_admin">Marketing Admin</option>
              <option value="super_admin">Super Admin</option>
            </Select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setNewAdminOpen(false)}>Cancel</Button>
            <Button type="submit">Create Administrator</Button>
          </div>
        </form>
      </Modal>
    </AdminShell>
  );
}
