"use client";

import React, { useEffect, useState, useCallback, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Download, Search, Eye, ShieldBan, ShieldCheck, Trash2, Bell } from "lucide-react";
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
import { formatDate, formatDateTime } from "@/lib/utils";

interface OwnerItem {
  id: string;
  ownerCode: string;
  fullName: string;
  mobileNumber: string | null;
  email: string | null;
  emailVerified?: boolean;
  shopName: string;
  registeredAt: string;
  lastActiveAt: string | null;
  accountStatus: string;
  verificationStatus: string;
  subscriptionPlan: string;
  subscriptionStatus: string;
}

function OwnersContent() {
  const searchParams = useSearchParams();
  const initialSearch = searchParams.get("search") || "";

  const [items, setItems] = useState<OwnerItem[]>([]);
  const [search, setSearch] = useState(initialSearch);
  const [accountStatus, setAccountStatus] = useState("");
  const [subscriptionStatus, setSubscriptionStatus] = useState("");
  const [sortBy, setSortBy] = useState("registeredAt");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [notifyOwner, setNotifyOwner] = useState<OwnerItem | null>(null);
  const [notifTitle, setNotifTitle] = useState("");
  const [notifMsg, setNotifMsg] = useState("");
  const [actionLoading, setActionLoading] = useState(false);

  const fetchOwners = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({
        page: String(page),
        pageSize: "20",
        sortBy,
        sortDir,
      });
      if (search.trim()) qs.set("search", search.trim());
      if (accountStatus) qs.set("accountStatus", accountStatus);
      if (subscriptionStatus) qs.set("subscriptionStatus", subscriptionStatus);

      const res = await adminFetch<{
        items: OwnerItem[];
        pagination: { total: number; totalPages: number };
      }>(`/api/admin/owners?${qs.toString()}`);

      setItems(res.items);
      setTotal(res.pagination.total);
      setTotalPages(res.pagination.totalPages);
    } catch (err) {
      setError(err instanceof ClientApiError ? err.message : "Failed to fetch shop owners");
    } finally {
      setLoading(false);
    }
  }, [page, search, accountStatus, subscriptionStatus, sortBy, sortDir]);

  useEffect(() => {
    fetchOwners();
  }, [fetchOwners]);

  async function toggleStatus(owner: OwnerItem) {
    const nextStatus = owner.accountStatus === "suspended" ? "active" : "suspended";
    if (
      !window.confirm(
        `${nextStatus === "suspended" ? "Suspend" : "Reactivate"} owner ${owner.fullName} (${owner.ownerCode})?`
      )
    ) {
      return;
    }
    try {
      await adminFetch(`/api/admin/owners/${owner.id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ accountStatus: nextStatus }),
      });
      await fetchOwners();
    } catch (err) {
      setError(err instanceof ClientApiError ? err.message : "Status update failed");
    }
  }

  async function handleDelete(owner: OwnerItem) {
    const confirmation = window.prompt(
      `Type DELETE to soft-delete owner ${owner.ownerCode} (${owner.fullName}). Local Android data is untouched.`
    );
    if (confirmation !== "DELETE") return;

    try {
      await adminFetch(`/api/admin/owners/${owner.id}`, { method: "DELETE" });
      await fetchOwners();
    } catch (err) {
      setError(err instanceof ClientApiError ? err.message : "Failed to delete owner");
    }
  }

  async function sendDirectNotification(e: React.FormEvent) {
    e.preventDefault();
    if (!notifyOwner) return;
    setActionLoading(true);
    try {
      await adminFetch("/api/admin/notifications/send", {
        method: "POST",
        body: JSON.stringify({
          title: notifTitle,
          message: notifMsg,
          category: "important_account_notice",
          targetScreen: "dashboard",
          audienceType: "individual",
          targetOwnerIds: [notifyOwner.id],
        }),
      });
      setNotifyOwner(null);
      setNotifTitle("");
      setNotifMsg("");
    } catch (err) {
      setError(err instanceof ClientApiError ? err.message : "Failed to send notification");
    } finally {
      setActionLoading(false);
    }
  }

  function exportCsv() {
    const qs = new URLSearchParams({ export: "csv" });
    if (search.trim()) qs.set("search", search.trim());
    if (accountStatus) qs.set("accountStatus", accountStatus);
    if (subscriptionStatus) qs.set("subscriptionStatus", subscriptionStatus);
    window.location.href = `/api/admin/owners?${qs.toString()}`;
  }

  return (
    <AdminShell>
      <PageHeader
        title="Shop Owners"
        subtitle={`${total} registered shop owner account${total === 1 ? "" : "s"}`}
        actions={
          <Button variant="outline" size="sm" onClick={exportCsv}>
            <Download className="h-3.5 w-3.5" />
            <span>Export CSV</span>
          </Button>
        }
      />

      {error && <ErrorBanner message={error} />}

      <Card>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          <div className="lg:col-span-2 relative">
            <Search className="h-3.5 w-3.5 text-[var(--dx-text-secondary)] absolute left-3 top-2.5 pointer-events-none" />
            <Input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search name, phone, shop, owner ID..."
              className="pl-8"
            />
          </div>
          <Select
            value={accountStatus}
            onChange={(e) => {
              setAccountStatus(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All Account Statuses</option>
            <option value="active">Active</option>
            <option value="suspended">Suspended</option>
            <option value="pending_verification">Pending Verification</option>
            <option value="deactivated">Deactivated</option>
          </Select>
          <Select
            value={subscriptionStatus}
            onChange={(e) => {
              setSubscriptionStatus(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All Subscriptions</option>
            <option value="active">Active</option>
            <option value="free_trial">Free Trial</option>
            <option value="expiring_soon">Expiring Soon</option>
            <option value="expired">Expired</option>
            <option value="cancelled">Cancelled</option>
          </Select>
          <Select
            value={`${sortBy}:${sortDir}`}
            onChange={(e) => {
              const [col, dir] = e.target.value.split(":");
              setSortBy(col);
              setSortDir(dir as "asc" | "desc");
            }}
          >
            <option value="registeredAt:desc">Newest Registered</option>
            <option value="registeredAt:asc">Oldest Registered</option>
            <option value="lastActiveAt:desc">Recently Active</option>
            <option value="fullName:asc">Name A–Z</option>
          </Select>
        </div>

        <div className="mt-4 overflow-x-auto">
          {loading ? (
            <LoadingState label="Loading shop owners..." />
          ) : items.length === 0 ? (
            <EmptyState
              title="No shop owners found"
              description="Owners appear here automatically once they verify their mobile number in the DukaanX Android app."
            />
          ) : (
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[var(--dx-border)] text-[11px] text-[var(--dx-text-secondary)] uppercase">
                  <th className="py-2.5 px-3">Owner ID</th>
                  <th className="py-2.5 px-3">Owner</th>
                  <th className="py-2.5 px-3">Mobile / Email</th>
                  <th className="py-2.5 px-3">Shop</th>
                  <th className="py-2.5 px-3">Registered</th>
                  <th className="py-2.5 px-3">Plan</th>
                  <th className="py-2.5 px-3">Subscription</th>
                  <th className="py-2.5 px-3">Last Active</th>
                  <th className="py-2.5 px-3">Account</th>
                  <th className="py-2.5 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--dx-border)]">
                {items.map((owner) => (
                  <tr key={owner.id} className="hover:bg-[var(--dx-row-hover)]">
                    <td className="py-2.5 px-3 font-mono text-[11px] text-[var(--dx-lime-text)]">
                      <Link href={`/owners/${owner.id}`} className="hover:underline">
                        {owner.ownerCode}
                      </Link>
                    </td>
                    <td className="py-2.5 px-3 font-medium text-[var(--dx-text-primary)]">
                      {owner.fullName}
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="text-[var(--dx-text-primary)]">{owner.mobileNumber || "—"}</div>
                      <div className="text-[11px] text-[var(--dx-text-secondary)]">
                        {owner.email || "—"}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-[var(--dx-text-primary)]">{owner.shopName}</td>
                    <td className="py-2.5 px-3 text-[var(--dx-text-secondary)]">
                      {formatDate(owner.registeredAt)}
                    </td>
                    <td className="py-2.5 px-3 text-[var(--dx-text-primary)]">
                      {owner.subscriptionPlan}
                    </td>
                    <td className="py-2.5 px-3">
                      <StatusBadge status={owner.subscriptionStatus} />
                    </td>
                    <td className="py-2.5 px-3 text-[var(--dx-text-secondary)]">
                      {owner.lastActiveAt ? formatDateTime(owner.lastActiveAt) : "—"}
                    </td>
                    <td className="py-2.5 px-3">
                      <StatusBadge status={owner.accountStatus} />
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="flex items-center justify-end gap-1">
                        <Link
                          href={`/owners/${owner.id}`}
                          className="rounded p-1.5 text-[var(--dx-text-secondary)] hover:bg-[var(--dx-hover)] hover:text-[var(--dx-lime-text)]"
                          title="View owner details"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </Link>
                        <button
                          type="button"
                          onClick={() => setNotifyOwner(owner)}
                          className="rounded p-1.5 text-[var(--dx-text-secondary)] hover:bg-[var(--dx-hover)] hover:text-[var(--dx-yellow-text)] cursor-pointer"
                          title="Send personal notification"
                        >
                          <Bell className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleStatus(owner)}
                          className="rounded p-1.5 text-[var(--dx-text-secondary)] hover:bg-[var(--dx-hover)] hover:text-[var(--dx-text-primary)] cursor-pointer"
                          title={owner.accountStatus === "suspended" ? "Reactivate" : "Suspend"}
                        >
                          {owner.accountStatus === "suspended" ? (
                            <ShieldCheck className="h-3.5 w-3.5 text-[var(--dx-lime-text)]" />
                          ) : (
                            <ShieldBan className="h-3.5 w-3.5 text-[var(--dx-yellow-text)]" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(owner)}
                          className="rounded p-1.5 text-[var(--dx-text-secondary)] hover:bg-[var(--dx-danger-bg)] hover:text-[var(--dx-danger-text)] cursor-pointer"
                          title="Soft-delete owner"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {totalPages > 1 && (
          <div className="mt-4 flex items-center justify-between border-t border-[var(--dx-border)] pt-3 text-xs text-[var(--dx-text-secondary)]">
            <span>
              Page {page} of {totalPages}
            </span>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
              >
                Previous
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </Button>
            </div>
          </div>
        )}
      </Card>

      <Modal
        open={Boolean(notifyOwner)}
        onClose={() => setNotifyOwner(null)}
        title={`Send Notification to ${notifyOwner?.fullName || ""}`}
        subtitle={`Target owner: ${notifyOwner?.ownerCode} (${notifyOwner?.mobileNumber || notifyOwner?.email || "—"})`}
      >
        <form onSubmit={sendDirectNotification} className="space-y-3">
          <div>
            <label className="block text-xs text-[var(--dx-text-secondary)] mb-1">Title</label>
            <Input
              required
              value={notifTitle}
              onChange={(e) => setNotifTitle(e.target.value)}
              placeholder="Important update regarding your DukaanX account"
            />
          </div>
          <div>
            <label className="block text-xs text-[var(--dx-text-secondary)] mb-1">Message</label>
            <Textarea
              required
              rows={3}
              value={notifMsg}
              onChange={(e) => setNotifMsg(e.target.value)}
              placeholder="Write personal message..."
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setNotifyOwner(null)}>
              Cancel
            </Button>
            <Button type="submit" disabled={actionLoading}>
              {actionLoading ? "Sending..." : "Send Push Notification"}
            </Button>
          </div>
        </form>
      </Modal>
    </AdminShell>
  );
}

export default function OwnersPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[var(--dx-bg-primary)]" />}>
      <OwnersContent />
    </Suspense>
  );
}
