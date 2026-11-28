"use client";

import React, { useEffect, useState, useCallback } from "react";
import { Bell, CalendarClock, Eye, Mail, Send, Smartphone, XCircle } from "lucide-react";
import { AdminShell } from "@/components/layout/AdminShell";
import {
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  Input,
  LoadingState,
  Modal,
  PageHeader,
  Select,
  StatusBadge,
  Textarea,
} from "@/components/ui/primitives";
import { adminFetch, ClientApiError } from "@/lib/admin-client";
import { formatDateTime } from "@/lib/utils";

interface Campaign {
  id: string;
  title: string;
  message: string;
  category: string;
  targetScreen: string;
  audienceType: string;
  channels: "push" | "email" | "both";
  status: string;
  scheduledFor: string | null;
  sentAt: string | null;
  totalRecipients: number;
  sentCount: number;
  failedCount: number;
  emailSentCount: number;
  emailFailedCount: number;
  createdAt: string;
}

interface OwnerOption {
  id: string;
  ownerCode: string;
  fullName: string;
  mobileNumber: string | null;
  email: string | null;
  shopName: string;
}

function parseListInput(raw: string): string[] {
  return raw
    .split(/[\n,;]+/)
    .map((v) => v.trim())
    .filter(Boolean);
}

export default function NotificationsPage() {
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [owners, setOwners] = useState<OwnerOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [category, setCategory] = useState("general_announcement");
  const [targetScreen, setTargetScreen] = useState("dashboard");
  const [channels, setChannels] = useState<"push" | "email" | "both">("both");
  const [audienceType, setAudienceType] = useState("all_owners");
  const [selectedOwnerIds, setSelectedOwnerIds] = useState<string[]>([]);
  const [directMobilesInput, setDirectMobilesInput] = useState("");
  const [directEmailsInput, setDirectEmailsInput] = useState("");
  const [ownerSearch, setOwnerSearch] = useState("");
  const [deliveryMode, setDeliveryMode] = useState<"now" | "schedule">("now");
  const [scheduledFor, setScheduledFor] = useState("");

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [previewInfo, setPreviewInfo] = useState<{
    channels: "push" | "email" | "both";
    recipientOwnerCount: number;
    activeDeviceTokenCount: number;
    targetEmailCount: number;
    sampleOwners: { id: string; ownerCode: string; fullName: string; fullMobile: string; email: string | null }[];
    sampleEmails: string[];
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [detailModal, setDetailModal] = useState<{
    campaign: Campaign;
    recipients: {
      id: string;
      ownerCode: string;
      ownerName: string;
      deliveryStatus: string;
      fcmMessageId: string | null;
      errorMessage: string | null;
    }[];
  } | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [campRes, ownerRes] = await Promise.all([
        adminFetch<{ campaigns: Campaign[] }>("/api/admin/notifications"),
        adminFetch<{ items: OwnerOption[] }>("/api/admin/owners?pageSize=100"),
      ]);
      setCampaigns(campRes.campaigns);
      setOwners(ownerRes.items);
    } catch (err) {
      setError(err instanceof ClientApiError ? err.message : "Failed to load notifications");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function openPreviewModal(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const targetEmails = parseListInput(directEmailsInput);
    const targetMobiles = parseListInput(directMobilesInput);

    try {
      const preview = await adminFetch<NonNullable<typeof previewInfo>>(
        "/api/admin/notifications/preview",
        {
          method: "POST",
          body: JSON.stringify({
            audienceType,
            channels,
            targetOwnerIds:
              audienceType === "individual" || audienceType === "custom" ? selectedOwnerIds : [],
            targetEmails,
            targetMobiles,
          }),
        }
      );
      setPreviewInfo(preview);
      setConfirmOpen(true);
    } catch (err) {
      setError(err instanceof ClientApiError ? err.message : "Failed to calculate audience");
    }
  }

  async function confirmAndDispatch() {
    setSubmitting(true);
    setError(null);
    const targetEmails = parseListInput(directEmailsInput);
    const targetMobiles = parseListInput(directMobilesInput);

    try {
      const endpoint =
        deliveryMode === "schedule"
          ? "/api/admin/notifications/schedule"
          : "/api/admin/notifications/send";

      await adminFetch(endpoint, {
        method: "POST",
        body: JSON.stringify({
          title,
          message,
          imageUrl: imageUrl.trim(),
          category,
          targetScreen,
          channels,
          audienceType,
          targetOwnerIds:
            audienceType === "individual" || audienceType === "custom" ? selectedOwnerIds : [],
          targetEmails,
          targetMobiles,
          ...(deliveryMode === "schedule" && scheduledFor
            ? { scheduledFor: new Date(scheduledFor).toISOString() }
            : {}),
        }),
      });

      setConfirmOpen(false);
      setTitle("");
      setMessage("");
      setImageUrl("");
      setSelectedOwnerIds([]);
      setDirectMobilesInput("");
      setDirectEmailsInput("");
      await loadData();
    } catch (err) {
      setError(err instanceof ClientApiError ? err.message : "Failed to dispatch notification");
    } finally {
      setSubmitting(false);
    }
  }

  async function cancelScheduled(id: string) {
    try {
      await adminFetch(`/api/admin/notifications/${id}/cancel`, { method: "PATCH" });
      await loadData();
    } catch (err) {
      setError(err instanceof ClientApiError ? err.message : "Failed to cancel campaign");
    }
  }

  async function viewCampaignDetail(id: string) {
    try {
      const res = await adminFetch<NonNullable<typeof detailModal>>(
        `/api/admin/notifications/${id}`
      );
      setDetailModal(res);
    } catch (err) {
      setError(err instanceof ClientApiError ? err.message : "Failed to load delivery details");
    }
  }

  const filteredOwners = owners.filter((o) => {
    const q = ownerSearch.toLowerCase();
    return (
      !q ||
      o.fullName.toLowerCase().includes(q) ||
      o.ownerCode.toLowerCase().includes(q) ||
      (o.mobileNumber || "").includes(q) ||
      (o.email && o.email.toLowerCase().includes(q)) ||
      o.shopName.toLowerCase().includes(q)
    );
  });

  function toggleOwnerSelection(id: string) {
    if (audienceType === "individual") {
      setSelectedOwnerIds([id]);
    } else {
      setSelectedOwnerIds((prev) =>
        prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
      );
    }
  }

  return (
    <AdminShell>
      <PageHeader
        title="Notification Centre (Push & Email)"
        subtitle="Send targeted or bulk FCM push notifications and emails by owner audience, mobile number, or email address"
      />

      {error && <ErrorBanner message={error} />}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <Card className="lg:col-span-5">
          <h2 className="text-sm font-semibold text-[var(--dx-text-primary)] mb-3 flex items-center gap-2">
            <Bell className="h-4 w-4 text-[var(--dx-lime-text)]" />
            Compose Notification
          </h2>
          <form onSubmit={openPreviewModal} className="space-y-3">
            <div>
              <label className="block text-xs text-[var(--dx-text-secondary)] mb-1">
                Notification Title / Email Subject
              </label>
              <Input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Your subscription is expiring soon"
              />
            </div>

            <div>
              <label className="block text-xs text-[var(--dx-text-secondary)] mb-1">
                Notification Message
              </label>
              <Textarea
                required
                rows={3}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Your DukaanX subscription expires in 3 days. Renew now..."
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs text-[var(--dx-text-secondary)] mb-1">Category</label>
                <Select value={category} onChange={(e) => setCategory(e.target.value)}>
                  <option value="general_announcement">General Announcement</option>
                  <option value="subscription_reminder">Subscription Reminder</option>
                  <option value="payment_update">Payment Update</option>
                  <option value="new_feature">New Feature</option>
                  <option value="promotional_offer">Promotional Offer</option>
                  <option value="important_account_notice">Important Account Notice</option>
                </Select>
              </div>
              <div>
                <label className="block text-xs text-[var(--dx-text-secondary)] mb-1">
                  Open Android Screen
                </label>
                <Select value={targetScreen} onChange={(e) => setTargetScreen(e.target.value)}>
                  <option value="dashboard">Dashboard</option>
                  <option value="subscription">Subscription Screen</option>
                  <option value="payment_history">Payment History</option>
                  <option value="feature_info">Feature Information</option>
                  <option value="support">Support Screen</option>
                  <option value="profile">Profile Screen</option>
                </Select>
              </div>
            </div>

            <div>
              <label className="block text-xs text-[var(--dx-text-secondary)] mb-1">
                Delivery Channel
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant={channels === "both" ? "primary" : "outline"}
                  onClick={() => setChannels("both")}
                >
                  Push + Email
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={channels === "push" ? "primary" : "outline"}
                  onClick={() => setChannels("push")}
                >
                  <Smartphone className="h-3 w-3" /> Push Only
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={channels === "email" ? "primary" : "outline"}
                  onClick={() => setChannels("email")}
                >
                  <Mail className="h-3 w-3" /> Email Only
                </Button>
              </div>
            </div>

            <div>
              <label className="block text-xs text-[var(--dx-text-secondary)] mb-1">
                Optional Image URL
              </label>
              <Input
                type="url"
                value={imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                placeholder="https://..."
              />
            </div>

            <div>
              <label className="block text-xs text-[var(--dx-text-secondary)] mb-1">
                Target Audience
              </label>
              <Select
                value={audienceType}
                onChange={(e) => {
                  setAudienceType(e.target.value);
                  setSelectedOwnerIds([]);
                }}
              >
                <option value="all_owners">Bulk: All Registered Owners</option>
                <option value="active_subscribers">Bulk: Active Subscribers</option>
                <option value="expired_subscribers">Bulk: Expired Subscribers</option>
                <option value="monthly_users">Bulk: Monthly Plan Users</option>
                <option value="yearly_users">Bulk: Yearly Plan Users</option>
                <option value="trial_users">Bulk: Trial Users</option>
                <option value="inactive_users">Bulk: Inactive Users (14+ days)</option>
                <option value="individual">Individual Owner (Pick / Number / Email)</option>
                <option value="custom">Custom Selected Audience</option>
              </Select>
            </div>

            {(audienceType === "individual" || audienceType === "custom") && (
              <div className="rounded-lg border border-[var(--dx-border)] bg-[var(--dx-card-secondary)] p-2.5 space-y-2">
                <Input
                  value={ownerSearch}
                  onChange={(e) => setOwnerSearch(e.target.value)}
                  placeholder="Search by name, mobile number, email, or shop..."
                />
                <div className="max-h-36 overflow-y-auto space-y-1">
                  {filteredOwners.map((o) => {
                    const checked = selectedOwnerIds.includes(o.id);
                    return (
                      <label
                        key={o.id}
                        className="flex items-center justify-between gap-2 rounded px-2 py-1 text-xs hover:bg-[var(--dx-hover)] cursor-pointer"
                      >
                        <div className="min-w-0">
                          <div className="truncate font-medium text-[var(--dx-text-primary)]">
                            {o.fullName} ({o.ownerCode})
                          </div>
                          <div className="truncate text-[10px] text-[var(--dx-text-secondary)]">
                            {o.mobileNumber || "—"} {o.email ? `· ${o.email}` : "· No email"}
                          </div>
                        </div>
                        <input
                          type={audienceType === "individual" ? "radio" : "checkbox"}
                          checked={checked}
                          onChange={() => toggleOwnerSelection(o.id)}
                          className="accent-[#A3F45B] shrink-0"
                        />
                      </label>
                    );
                  })}
                </div>
                <div className="text-[11px] text-[var(--dx-lime-text)]">
                  Selected: {selectedOwnerIds.length} owner(s)
                </div>
              </div>
            )}

            {/* Direct Target by Mobile Number & Email Address */}
            <div className="rounded-lg border border-[var(--dx-border)] bg-[var(--dx-card-secondary)] p-2.5 space-y-2">
              <div className="text-[11px] font-medium text-[var(--dx-text-primary)]">
                Direct Target by Mobile Number & Email (Optional)
              </div>
              <div>
                <label className="block text-[10px] text-[var(--dx-text-secondary)] mb-1">
                  Mobile Number(s) (comma-separated, matches owner accounts for Push + Email)
                </label>
                <Input
                  value={directMobilesInput}
                  onChange={(e) => setDirectMobilesInput(e.target.value)}
                  placeholder="9876543210, +919876543211"
                />
              </div>
              <div>
                <label className="block text-[10px] text-[var(--dx-text-secondary)] mb-1">
                  Email Address(es) (comma-separated, sends Email + matches owner Push)
                </label>
                <Input
                  value={directEmailsInput}
                  onChange={(e) => setDirectEmailsInput(e.target.value)}
                  placeholder="owner@shop.com, support@shop.in"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <Button
                type="button"
                variant={deliveryMode === "now" ? "primary" : "outline"}
                size="sm"
                onClick={() => setDeliveryMode("now")}
              >
                <Send className="h-3.5 w-3.5" /> Send Now
              </Button>
              <Button
                type="button"
                variant={deliveryMode === "schedule" ? "secondary" : "outline"}
                size="sm"
                onClick={() => setDeliveryMode("schedule")}
              >
                <CalendarClock className="h-3.5 w-3.5" /> Schedule Later
              </Button>
            </div>

            {deliveryMode === "schedule" && (
              <div>
                <label className="block text-xs text-[var(--dx-text-secondary)] mb-1">
                  Schedule Date & Time
                </label>
                <Input
                  type="datetime-local"
                  required
                  value={scheduledFor}
                  onChange={(e) => setScheduledFor(e.target.value)}
                />
              </div>
            )}

            <Button type="submit" className="w-full">
              Preview & Confirm Recipients
            </Button>
          </form>
        </Card>

        <Card className="lg:col-span-7">
          <h2 className="text-sm font-semibold text-[var(--dx-text-primary)] mb-3">
            Campaign History & Delivery Results
          </h2>
          {loading ? (
            <LoadingState label="Loading notification campaigns..." />
          ) : campaigns.length === 0 ? (
            <EmptyState
              title="No campaigns sent yet"
              description="Use the notification composer to send or schedule Push and Email notifications to shop owners."
            />
          ) : (
            <div className="space-y-2.5">
              {campaigns.map((c) => (
                <div
                  key={c.id}
                  className="rounded-lg border border-[var(--dx-border)] bg-[var(--dx-card-secondary)] p-3 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-[var(--dx-text-primary)]">
                          {c.title}
                        </span>
                        <StatusBadge status={c.status} />
                        <span className="rounded bg-[var(--dx-card-primary)] border border-[var(--dx-border)] px-1.5 py-0.5 text-[10px] text-[var(--dx-text-secondary)]">
                          {c.audienceType.replace(/_/g, " ")}
                        </span>
                        <span className="rounded bg-[var(--dx-card-primary)] border border-[var(--dx-border)] px-1.5 py-0.5 text-[10px] uppercase text-[var(--dx-yellow-text)]">
                          {c.channels || "push"}
                        </span>
                      </div>
                      <p className="mt-1 text-[var(--dx-text-secondary)]">{c.message}</p>
                      <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-[var(--dx-text-secondary)]">
                        <span>
                          Push Sent: <strong className="text-[var(--dx-lime-text)]">{c.sentCount}</strong>
                        </span>
                        <span>
                          Push Failed:{" "}
                          <strong className="text-[var(--dx-danger-text)]">{c.failedCount}</strong>
                        </span>
                        <span>
                          Email Sent:{" "}
                          <strong className="text-[var(--dx-lime-text)]">{c.emailSentCount ?? 0}</strong>
                        </span>
                        <span>
                          Email Failed:{" "}
                          <strong className="text-[var(--dx-danger-text)]">
                            {c.emailFailedCount ?? 0}
                          </strong>
                        </span>
                        <span>
                          Deep Link:{" "}
                          <strong className="text-[var(--dx-text-primary)]">{c.targetScreen}</strong>
                        </span>
                        <span>
                          {c.scheduledFor && c.status === "scheduled"
                            ? `Scheduled: ${formatDateTime(c.scheduledFor)}`
                            : formatDateTime(c.sentAt || c.createdAt)}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => viewCampaignDetail(c.id)}
                        className="rounded p-1.5 text-[var(--dx-text-secondary)] hover:bg-[var(--dx-hover)] hover:text-[var(--dx-text-primary)] cursor-pointer"
                        title="Delivery breakdown"
                      >
                        <Eye className="h-3.5 w-3.5" />
                      </button>
                      {c.status === "scheduled" && (
                        <button
                          type="button"
                          onClick={() => cancelScheduled(c.id)}
                          className="rounded p-1.5 text-[var(--dx-text-secondary)] hover:bg-[var(--dx-danger-bg)] hover:text-[var(--dx-danger-text)] cursor-pointer"
                          title="Cancel scheduled campaign"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      <Modal
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title="Confirm Notification Dispatch"
        subtitle="Review recipient counts across Push & Email before sending"
      >
        <div className="space-y-4 text-xs">
          <div className="rounded-lg border border-[var(--dx-border)] bg-[var(--dx-card-secondary)] p-3">
            <div className="text-[11px] text-[var(--dx-text-secondary)] uppercase">
              Notification Preview ({channels === "both" ? "Push + Email" : channels})
            </div>
            <div className="mt-1.5 text-sm font-semibold text-[var(--dx-text-primary)]">{title}</div>
            <p className="mt-1 text-[var(--dx-text-secondary)]">{message}</p>
            <div className="mt-2 flex gap-2 text-[11px] text-[var(--dx-yellow-text)]">
              <span>Category: {category.replace(/_/g, " ")}</span>
              <span>·</span>
              <span>Target screen: {targetScreen}</span>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2.5">
            <Card secondary className="p-3">
              <div className="text-[11px] text-[var(--dx-text-secondary)]">Matched Owners</div>
              <div className="mt-1 text-lg font-bold text-[var(--dx-lime-text)]">
                {previewInfo?.recipientOwnerCount ?? 0}
              </div>
            </Card>
            <Card secondary className="p-3">
              <div className="text-[11px] text-[var(--dx-text-secondary)]">Active FCM Tokens</div>
              <div className="mt-1 text-lg font-bold text-[var(--dx-yellow-text)]">
                {previewInfo?.activeDeviceTokenCount ?? 0}
              </div>
            </Card>
            <Card secondary className="p-3">
              <div className="text-[11px] text-[var(--dx-text-secondary)]">Target Emails</div>
              <div className="mt-1 text-lg font-bold text-[var(--dx-lime-text)]">
                {previewInfo?.targetEmailCount ?? 0}
              </div>
            </Card>
          </div>

          {previewInfo && previewInfo.sampleEmails.length > 0 && (
            <div className="rounded-lg border border-[var(--dx-border)] bg-[var(--dx-card-secondary)] p-2.5">
              <div className="text-[10px] uppercase text-[var(--dx-text-secondary)] mb-1">
                Email Recipients Sample
              </div>
              <div className="flex flex-wrap gap-1.5">
                {previewInfo.sampleEmails.map((em) => (
                  <span
                    key={em}
                    className="rounded border border-[var(--dx-border)] bg-[var(--dx-card-primary)] px-2 py-0.5 text-[11px] text-[var(--dx-text-primary)]"
                  >
                    {em}
                  </span>
                ))}
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setConfirmOpen(false)}>
              Back to Edit
            </Button>
            <Button onClick={confirmAndDispatch} disabled={submitting}>
              {submitting
                ? "Processing..."
                : deliveryMode === "schedule"
                  ? "Confirm Schedule"
                  : "Confirm & Send Now"}
            </Button>
          </div>
        </div>
      </Modal>

      <Modal
        open={Boolean(detailModal)}
        onClose={() => setDetailModal(null)}
        title={`Delivery Log: ${detailModal?.campaign.title || ""}`}
        maxWidth="max-w-2xl"
      >
        {detailModal && (
          <div className="space-y-2 max-h-96 overflow-y-auto text-xs">
            {detailModal.recipients.length === 0 ? (
              <p className="text-[var(--dx-text-secondary)]">
                No push recipient delivery rows recorded (check Email Delivery Logs in Admin Settings if sent via Email Only).
              </p>
            ) : (
              detailModal.recipients.map((r) => (
                <div
                  key={r.id}
                  className="flex items-center justify-between rounded-lg border border-[var(--dx-border)] bg-[var(--dx-card-secondary)] px-3 py-2"
                >
                  <div>
                    <div className="font-medium text-[var(--dx-text-primary)]">
                      {r.ownerName} ({r.ownerCode})
                    </div>
                    <div className="text-[11px] text-[var(--dx-text-secondary)]">
                      {r.fcmMessageId || r.errorMessage || "Delivered"}
                    </div>
                  </div>
                  <StatusBadge status={r.deliveryStatus} />
                </div>
              ))
            )}
          </div>
        )}
      </Modal>
    </AdminShell>
  );
}
