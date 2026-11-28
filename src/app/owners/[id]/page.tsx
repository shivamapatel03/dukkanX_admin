"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  Bell,
  Download,
  Edit3,
  Plus,
  Shield,
  ShieldAlert,
  CalendarPlus,
} from "lucide-react";
import { AdminShell } from "@/components/layout/AdminShell";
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
import { adminFetch, ClientApiError } from "@/lib/admin-client";
import { formatDate, formatDateTime, formatInrFromPaise } from "@/lib/utils";

interface OwnerDetailPayload {
  owner: {
    id: string;
    ownerCode: string;
    fullName: string;
    fullMobile: string | null;
    email: string | null;
    emailVerified?: boolean;
    accountStatus: string;
    verificationStatus: string;
    registeredAt: string;
    lastLoginAt: string | null;
    lastActiveAt: string | null;
  };
  shop: {
    id: string;
    shopName: string;
    shopType: string;
    shopAddress: string;
    city: string;
    state: string;
    pinCode: string;
    gstin: string | null;
    contactNumber: string | null;
  } | null;
  accountSummary: {
    registeredDeviceCount: number;
    latestAppVersion: string | null;
  };
  devices: {
    id: string;
    deviceModel: string;
    androidVersion: string;
    appVersion: string;
    tokenStatus: string;
    lastActiveAt: string;
  }[];
  currentSubscription: {
    id: string;
    planId: string;
    planName: string;
    effectiveStatus: string;
    startDate: string;
    expiryDate: string;
  } | null;
  subscriptionHistory: {
    id: string;
    planName: string;
    effectiveStatus: string;
    amountInPaise: number;
    startDate: string;
    expiryDate: string;
  }[];
  paymentHistory: {
    id: string;
    transactionRef: string;
    planName: string;
    amountInPaise: number;
    status: string;
    razorpayPaymentId: string | null;
    createdAt: string;
  }[];
  activityEvents: {
    id: string;
    eventType: string;
    description: string;
    createdAt: string;
  }[];
  internalNotes: {
    id: string;
    note: string;
    adminName: string;
    createdAt: string;
  }[];
}

interface PlanOption {
  id: string;
  code: string;
  name: string;
  priceInPaise: number;
}

export default function OwnerDetailsPage() {
  const params = useParams<{ id: string }>();
  const ownerId = params.id;

  const [detail, setDetail] = useState<OwnerDetailPayload | null>(null);
  const [plans, setPlans] = useState<PlanOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [editOpen, setEditOpen] = useState(false);
  const [editName, setEditName] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [editShopName, setEditShopName] = useState("");
  const [editShopType, setEditShopType] = useState("");
  const [editAddress, setEditAddress] = useState("");
  const [editCity, setEditCity] = useState("");
  const [editState, setEditState] = useState("");
  const [editPin, setEditPin] = useState("");
  const [editGstin, setEditGstin] = useState("");

  const [subModal, setSubModal] = useState<"trial" | "assign" | "extend" | null>(null);
  const [selectedPlanId, setSelectedPlanId] = useState("");
  const [extendDays, setExtendDays] = useState("30");

  const [notifOpen, setNotifOpen] = useState(false);
  const [notifTitle, setNotifTitle] = useState("");
  const [notifMessage, setNotifMessage] = useState("");
  const [noteInput, setNoteInput] = useState("");

  const loadOwner = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [ownerData, planData] = await Promise.all([
        adminFetch<OwnerDetailPayload>(`/api/admin/owners/${ownerId}`),
        adminFetch<{ plans: PlanOption[] }>("/api/admin/plans"),
      ]);
      setDetail(ownerData);
      setPlans(planData.plans);
      if (planData.plans[0] && !selectedPlanId) {
        setSelectedPlanId(planData.plans[0].id);
      }

      setEditName(ownerData.owner.fullName);
      setEditEmail(ownerData.owner.email || "");
      setEditShopName(ownerData.shop?.shopName || "");
      setEditShopType(ownerData.shop?.shopType || "Retail Store");
      setEditAddress(ownerData.shop?.shopAddress || "");
      setEditCity(ownerData.shop?.city || "");
      setEditState(ownerData.shop?.state || "");
      setEditPin(ownerData.shop?.pinCode || "");
      setEditGstin(ownerData.shop?.gstin || "");
    } catch (err) {
      setError(err instanceof ClientApiError ? err.message : "Failed to load owner profile");
    } finally {
      setLoading(false);
    }
  }, [ownerId, selectedPlanId]);

  useEffect(() => {
    loadOwner();
  }, [loadOwner]);

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    try {
      await adminFetch(`/api/admin/owners/${ownerId}`, {
        method: "PATCH",
        body: JSON.stringify({
          fullName: editName,
          email: editEmail || null,
          shop: {
            shopName: editShopName,
            shopType: editShopType,
            shopAddress: editAddress,
            city: editCity,
            state: editState,
            pinCode: editPin,
            gstin: editGstin || null,
          },
        }),
      });
      setEditOpen(false);
      await loadOwner();
    } catch (err) {
      setError(err instanceof ClientApiError ? err.message : "Update failed");
    }
  }

  async function changeAccountStatus(newStatus: string) {
    if (!window.confirm(`Change account status to "${newStatus}"?`)) return;
    try {
      await adminFetch(`/api/admin/owners/${ownerId}/status`, {
        method: "PATCH",
        body: JSON.stringify({ accountStatus: newStatus }),
      });
      await loadOwner();
    } catch (err) {
      setError(err instanceof ClientApiError ? err.message : "Failed to update account status");
    }
  }

  async function submitSubscriptionAction(e: React.FormEvent) {
    e.preventDefault();
    try {
      if (subModal === "extend" && detail?.currentSubscription) {
        await adminFetch(`/api/admin/subscriptions/${detail.currentSubscription.id}/extend`, {
          method: "POST",
          body: JSON.stringify({ extendDays: Number(extendDays), reason: "Admin extension" }),
        });
      } else {
        await adminFetch("/api/admin/subscriptions", {
          method: "POST",
          body: JSON.stringify({
            ownerId,
            planId: selectedPlanId,
            status: subModal === "trial" ? "free_trial" : "active",
            durationDays: subModal === "trial" ? Number(extendDays) : undefined,
          }),
        });
      }
      setSubModal(null);
      await loadOwner();
    } catch (err) {
      setError(err instanceof ClientApiError ? err.message : "Subscription action failed");
    }
  }

  async function sendNotification(e: React.FormEvent) {
    e.preventDefault();
    try {
      await adminFetch("/api/admin/notifications/send", {
        method: "POST",
        body: JSON.stringify({
          title: notifTitle,
          message: notifMessage,
          category: "important_account_notice",
          targetScreen: "dashboard",
          audienceType: "individual",
          targetOwnerIds: [ownerId],
        }),
      });
      setNotifOpen(false);
      setNotifTitle("");
      setNotifMessage("");
    } catch (err) {
      setError(err instanceof ClientApiError ? err.message : "Failed to send notification");
    }
  }

  async function addNote(e: React.FormEvent) {
    e.preventDefault();
    if (!noteInput.trim()) return;
    try {
      await adminFetch(`/api/admin/owners/${ownerId}/notes`, {
        method: "POST",
        body: JSON.stringify({ note: noteInput }),
      });
      setNoteInput("");
      await loadOwner();
    } catch (err) {
      setError(err instanceof ClientApiError ? err.message : "Failed to add note");
    }
  }

  return (
    <AdminShell>
      <div className="flex items-center gap-2 text-xs text-[var(--dx-text-secondary)]">
        <Link href="/owners" className="inline-flex items-center gap-1 hover:text-[var(--dx-text-primary)]">
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Shop Owners
        </Link>
      </div>

      {error && <ErrorBanner message={error} />}

      {loading && !detail ? (
        <LoadingState label="Loading shop owner profile..." />
      ) : detail ? (
        <>
          <PageHeader
            title={`${detail.owner.fullName} (${detail.owner.ownerCode})`}
            subtitle={`${detail.owner.fullMobile ? `Mobile: ${detail.owner.fullMobile}` : `Email: ${detail.owner.email || "—"}`} · Registered ${formatDate(detail.owner.registeredAt)}`}
            actions={
              <>
                <Button variant="outline" size="sm" onClick={() => setEditOpen(true)}>
                  <Edit3 className="h-3.5 w-3.5" />
                  <span>Edit Profile</span>
                </Button>
                <Button variant="outline" size="sm" onClick={() => setNotifOpen(true)}>
                  <Bell className="h-3.5 w-3.5 text-[var(--dx-yellow-text)]" />
                  <span>Send Notification</span>
                </Button>
                <a href={`/api/admin/owners/${ownerId}/export`}>
                  <Button variant="outline" size="sm">
                    <Download className="h-3.5 w-3.5" />
                    <span>Export Data</span>
                  </Button>
                </a>
                {detail.owner.accountStatus === "suspended" ? (
                  <Button size="sm" onClick={() => changeAccountStatus("active")}>
                    Reactivate Account
                  </Button>
                ) : (
                  <Button variant="danger" size="sm" onClick={() => changeAccountStatus("suspended")}>
                    <ShieldAlert className="h-3.5 w-3.5" />
                    <span>Suspend</span>
                  </Button>
                )}
              </>
            }
          />

          <div className="flex items-center gap-2 rounded-lg border border-[var(--dx-border)] bg-[var(--dx-card-secondary)] px-3 py-2 text-[11px] text-[var(--dx-text-secondary)]">
            <Shield className="h-3.5 w-3.5 text-[var(--dx-lime-text)] shrink-0" />
            <span>
              Privacy Boundary: Local shop products, inventory, customer ledger, and GST bills are strictly stored offline in the owner&apos;s Android Room database and are inaccessible here.
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <Card>
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--dx-text-secondary)] mb-3">
                Personal Information
              </h2>
              <dl className="space-y-2 text-xs">
                <div className="flex justify-between">
                  <dt className="text-[var(--dx-text-secondary)]">Owner ID</dt>
                  <dd className="font-mono text-[var(--dx-lime-text)]">{detail.owner.ownerCode}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[var(--dx-text-secondary)]">Full Name</dt>
                  <dd className="text-[var(--dx-text-primary)] font-medium">{detail.owner.fullName}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[var(--dx-text-secondary)]">Mobile Number</dt>
                  <dd className="text-[var(--dx-text-primary)]">{detail.owner.fullMobile || "—"}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[var(--dx-text-secondary)]">Email</dt>
                  <dd className="text-[var(--dx-text-primary)]">
                    {detail.owner.email ? `${detail.owner.email}${detail.owner.emailVerified ? " ✓" : ""}` : "—"}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[var(--dx-text-secondary)]">Verification</dt>
                  <dd><StatusBadge status={detail.owner.verificationStatus} /></dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[var(--dx-text-secondary)]">Account Status</dt>
                  <dd><StatusBadge status={detail.owner.accountStatus} /></dd>
                </div>
              </dl>
            </Card>

            <Card>
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--dx-text-secondary)] mb-3">
                Shop Information
              </h2>
              {detail.shop ? (
                <dl className="space-y-2 text-xs">
                  <div className="flex justify-between">
                    <dt className="text-[var(--dx-text-secondary)]">Shop Name</dt>
                    <dd className="text-[var(--dx-text-primary)] font-medium">{detail.shop.shopName}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-[var(--dx-text-secondary)]">Shop Type</dt>
                    <dd className="text-[var(--dx-text-primary)]">{detail.shop.shopType}</dd>
                  </div>
                  <div className="flex justify-between gap-4">
                    <dt className="text-[var(--dx-text-secondary)] shrink-0">Address</dt>
                    <dd className="text-[var(--dx-text-primary)] text-right">{detail.shop.shopAddress || "—"}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-[var(--dx-text-secondary)]">City / State</dt>
                    <dd className="text-[var(--dx-text-primary)]">
                      {[detail.shop.city, detail.shop.state].filter(Boolean).join(", ") || "—"}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-[var(--dx-text-secondary)]">PIN Code</dt>
                    <dd className="text-[var(--dx-text-primary)]">{detail.shop.pinCode || "—"}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-[var(--dx-text-secondary)]">GSTIN</dt>
                    <dd className="font-mono text-[var(--dx-text-primary)]">
                      {detail.shop.gstin || "Not provided"}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-[var(--dx-text-secondary)]">Shop Contact</dt>
                    <dd className="text-[var(--dx-text-primary)]">{detail.shop.contactNumber || "—"}</dd>
                  </div>
                </dl>
              ) : (
                <p className="text-xs text-[var(--dx-text-secondary)]">
                  Shop profile not yet registered.
                </p>
              )}
            </Card>

            <Card>
              <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--dx-text-secondary)] mb-3">
                Account & Subscription
              </h2>
              <dl className="space-y-2 text-xs">
                <div className="flex justify-between">
                  <dt className="text-[var(--dx-text-secondary)]">Last Login</dt>
                  <dd className="text-[var(--dx-text-primary)]">
                    {formatDateTime(detail.owner.lastLoginAt)}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[var(--dx-text-secondary)]">Last Active</dt>
                  <dd className="text-[var(--dx-text-primary)]">
                    {formatDateTime(detail.owner.lastActiveAt)}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[var(--dx-text-secondary)]">Registered Devices</dt>
                  <dd className="text-[var(--dx-text-primary)]">
                    {detail.accountSummary.registeredDeviceCount}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[var(--dx-text-secondary)]">App Version</dt>
                  <dd className="font-mono text-[var(--dx-lime-text)]">
                    {detail.accountSummary.latestAppVersion || "—"}
                  </dd>
                </div>
                <div className="border-t border-[var(--dx-border)] pt-2 flex justify-between">
                  <dt className="text-[var(--dx-text-secondary)]">Current Plan</dt>
                  <dd className="text-[var(--dx-text-primary)] font-medium">
                    {detail.currentSubscription?.planName || "None"}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[var(--dx-text-secondary)]">Sub Status</dt>
                  <dd>
                    <StatusBadge status={detail.currentSubscription?.effectiveStatus || "expired"} />
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-[var(--dx-text-secondary)]">Expiry Date</dt>
                  <dd className="text-[var(--dx-text-primary)]">
                    {formatDate(detail.currentSubscription?.expiryDate)}
                  </dd>
                </div>
              </dl>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {detail.currentSubscription && (
                  <Button size="sm" variant="outline" onClick={() => setSubModal("extend")}>
                    <CalendarPlus className="h-3 w-3" /> Extend
                  </Button>
                )}
                <Button size="sm" variant="outline" onClick={() => setSubModal("trial")}>
                  Grant Trial
                </Button>
                <Button size="sm" variant="primary" onClick={() => setSubModal("assign")}>
                  Change Plan
                </Button>
              </div>
            </Card>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <Card>
              <h2 className="text-sm font-semibold text-[var(--dx-text-primary)] mb-3">
                Payment & Renewal History
              </h2>
              <div className="space-y-2">
                {detail.paymentHistory.length === 0 ? (
                  <p className="text-xs text-[var(--dx-text-secondary)]">
                    No payment transactions yet.
                  </p>
                ) : (
                  detail.paymentHistory.map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between rounded-lg border border-[var(--dx-border)] bg-[var(--dx-card-secondary)] px-3 py-2 text-xs"
                    >
                      <div>
                        <div className="font-medium text-[var(--dx-text-primary)]">
                          {p.planName} · {formatInrFromPaise(p.amountInPaise)}
                        </div>
                        <div className="text-[11px] text-[var(--dx-text-secondary)]">
                          {p.transactionRef} · {formatDateTime(p.createdAt)}
                        </div>
                      </div>
                      <StatusBadge status={p.status} />
                    </div>
                  ))
                )}
              </div>
            </Card>

            <Card>
              <h2 className="text-sm font-semibold text-[var(--dx-text-primary)] mb-3">
                Internal Admin Notes
              </h2>
              <form onSubmit={addNote} className="flex gap-2 mb-3">
                <Input
                  value={noteInput}
                  onChange={(e) => setNoteInput(e.target.value)}
                  placeholder="Add private internal note (not visible to owner)..."
                />
                <Button type="submit" size="sm">
                  <Plus className="h-3.5 w-3.5" /> Add
                </Button>
              </form>
              <div className="space-y-2 max-h-56 overflow-y-auto">
                {detail.internalNotes.length === 0 ? (
                  <p className="text-xs text-[var(--dx-text-secondary)]">
                    No internal notes recorded.
                  </p>
                ) : (
                  detail.internalNotes.map((n) => (
                    <div
                      key={n.id}
                      className="rounded-lg border border-[var(--dx-border)] bg-[var(--dx-card-secondary)] p-2.5 text-xs"
                    >
                      <p className="text-[var(--dx-text-primary)]">{n.note}</p>
                      <div className="mt-1 text-[10px] text-[var(--dx-text-secondary)]">
                        {n.adminName} · {formatDateTime(n.createdAt)}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </Card>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <Card>
              <h2 className="text-sm font-semibold text-[var(--dx-text-primary)] mb-3">
                Registered Devices
              </h2>
              {detail.devices.length === 0 ? (
                <p className="text-xs text-[var(--dx-text-secondary)]">No devices registered.</p>
              ) : (
                <div className="space-y-2">
                  {detail.devices.map((d) => (
                    <div
                      key={d.id}
                      className="flex items-center justify-between rounded-lg border border-[var(--dx-border)] bg-[var(--dx-card-secondary)] px-3 py-2 text-xs"
                    >
                      <div>
                        <div className="font-medium text-[var(--dx-text-primary)]">
                          {d.deviceModel} (Android {d.androidVersion})
                        </div>
                        <div className="text-[11px] text-[var(--dx-text-secondary)]">
                          App v{d.appVersion} · Active {formatDateTime(d.lastActiveAt)}
                        </div>
                      </div>
                      <StatusBadge status={d.tokenStatus} />
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card>
              <h2 className="text-sm font-semibold text-[var(--dx-text-primary)] mb-3">
                Account Activity History
              </h2>
              <div className="space-y-2 max-h-64 overflow-y-auto">
                {detail.activityEvents.length === 0 ? (
                  <p className="text-xs text-[var(--dx-text-secondary)]">
                    No platform activity events yet.
                  </p>
                ) : (
                  detail.activityEvents.map((ev) => (
                    <div
                      key={ev.id}
                      className="flex items-start justify-between gap-2 rounded-lg border border-[var(--dx-border)] bg-[var(--dx-card-secondary)] px-3 py-2 text-xs"
                    >
                      <div>
                        <StatusBadge status={ev.eventType} />
                        <p className="mt-1 text-[var(--dx-text-primary)]">{ev.description}</p>
                      </div>
                      <span className="text-[10px] text-[var(--dx-text-muted)] shrink-0">
                        {formatDateTime(ev.createdAt)}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </Card>
          </div>
        </>
      ) : null}

      <Modal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        title="Edit Owner & Shop Profile"
        maxWidth="max-w-xl"
      >
        <form onSubmit={saveProfile} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-[var(--dx-text-secondary)] mb-1">Owner Name</label>
              <Input required value={editName} onChange={(e) => setEditName(e.target.value)} />
            </div>
            <div>
              <label className="block text-xs text-[var(--dx-text-secondary)] mb-1">Email</label>
              <Input type="email" value={editEmail} onChange={(e) => setEditEmail(e.target.value)} />
            </div>
            <div>
              <label className="block text-xs text-[var(--dx-text-secondary)] mb-1">Shop Name</label>
              <Input required value={editShopName} onChange={(e) => setEditShopName(e.target.value)} />
            </div>
            <div>
              <label className="block text-xs text-[var(--dx-text-secondary)] mb-1">Shop Type</label>
              <Input value={editShopType} onChange={(e) => setEditShopType(e.target.value)} />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs text-[var(--dx-text-secondary)] mb-1">Shop Address</label>
              <Input value={editAddress} onChange={(e) => setEditAddress(e.target.value)} />
            </div>
            <div>
              <label className="block text-xs text-[var(--dx-text-secondary)] mb-1">City</label>
              <Input value={editCity} onChange={(e) => setEditCity(e.target.value)} />
            </div>
            <div>
              <label className="block text-xs text-[var(--dx-text-secondary)] mb-1">State</label>
              <Input value={editState} onChange={(e) => setEditState(e.target.value)} />
            </div>
            <div>
              <label className="block text-xs text-[var(--dx-text-secondary)] mb-1">PIN Code</label>
              <Input value={editPin} onChange={(e) => setEditPin(e.target.value)} />
            </div>
            <div>
              <label className="block text-xs text-[var(--dx-text-secondary)] mb-1">GSTIN</label>
              <Input value={editGstin} onChange={(e) => setEditGstin(e.target.value)} />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setEditOpen(false)}>Cancel</Button>
            <Button type="submit">Save Changes</Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(subModal)}
        onClose={() => setSubModal(null)}
        title={
          subModal === "extend"
            ? "Extend Subscription"
            : subModal === "trial"
              ? "Grant Free Trial"
              : "Assign / Change Plan"
        }
      >
        <form onSubmit={submitSubscriptionAction} className="space-y-3">
          {subModal !== "extend" && (
            <div>
              <label className="block text-xs text-[var(--dx-text-secondary)] mb-1">Plan</label>
              <Select value={selectedPlanId} onChange={(e) => setSelectedPlanId(e.target.value)}>
                {plans.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({formatInrFromPaise(p.priceInPaise)})
                  </option>
                ))}
              </Select>
            </div>
          )}
          {(subModal === "extend" || subModal === "trial") && (
            <div>
              <label className="block text-xs text-[var(--dx-text-secondary)] mb-1">Days</label>
              <Input
                type="number"
                min={1}
                max={365}
                required
                value={extendDays}
                onChange={(e) => setExtendDays(e.target.value)}
              />
            </div>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setSubModal(null)}>Cancel</Button>
            <Button type="submit">Confirm</Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={notifOpen}
        onClose={() => setNotifOpen(false)}
        title="Send Personal Notification"
      >
        <form onSubmit={sendNotification} className="space-y-3">
          <div>
            <label className="block text-xs text-[var(--dx-text-secondary)] mb-1">Title</label>
            <Input required value={notifTitle} onChange={(e) => setNotifTitle(e.target.value)} />
          </div>
          <div>
            <label className="block text-xs text-[var(--dx-text-secondary)] mb-1">Message</label>
            <Textarea
              required
              rows={3}
              value={notifMessage}
              onChange={(e) => setNotifMessage(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setNotifOpen(false)}>Cancel</Button>
            <Button type="submit">Send Notification</Button>
          </div>
        </form>
      </Modal>
    </AdminShell>
  );
}
