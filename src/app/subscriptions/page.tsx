"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { CalendarPlus, CheckCircle2, Plus, RefreshCw, XCircle } from "lucide-react";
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
  StatCard,
  StatusBadge,
} from "@/components/ui/primitives";
import { adminFetch, ClientApiError } from "@/lib/admin-client";
import { formatDate, formatInrFromPaise } from "@/lib/utils";

interface SubscriptionItem {
  id: string;
  ownerId: string;
  ownerCode: string;
  ownerName: string;
  shopName: string;
  planId: string;
  planName: string;
  amountInPaise: number;
  startDate: string;
  expiryDate: string;
  status: string;
  paymentStatus: string;
}

interface PlanItem {
  id: string;
  code: string;
  name: string;
  billingCycle: string;
  durationDays: number;
  priceInPaise: number;
  trialDays: number;
  isActive: boolean;
}

export default function SubscriptionsPage() {
  const [overview, setOverview] = useState({
    total: 0,
    active: 0,
    expired: 0,
    cancelled: 0,
    trial: 0,
    expiring7Days: 0,
    expiring30Days: 0,
  });
  const [items, setItems] = useState<SubscriptionItem[]>([]);
  const [plans, setPlans] = useState<PlanItem[]>([]);
  const [owners, setOwners] = useState<{ id: string; ownerCode: string; fullName: string }[]>([]);
  const [statusFilter, setStatusFilter] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [newOwnerId, setNewOwnerId] = useState("");
  const [newPlanId, setNewPlanId] = useState("");
  const [newStatus, setNewStatus] = useState("active");
  const [newCoupon, setNewCoupon] = useState("");

  const [editPlan, setEditPlan] = useState<PlanItem | null>(null);
  const [planPriceRupees, setPlanPriceRupees] = useState("29");
  const [planTrialDays, setPlanTrialDays] = useState("14");
  const [defaultTrialInput, setDefaultTrialInput] = useState("14");
  const [bulkExtendDays, setBulkExtendDays] = useState("7");
  const [includeExpiredTrials, setIncludeExpiredTrials] = useState(false);
  const [trialSaving, setTrialSaving] = useState(false);
  const [trialNotice, setTrialNotice] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (statusFilter) qs.set("status", statusFilter);
      if (search.trim()) qs.set("search", search.trim());

      const [subRes, planRes, ownerRes] = await Promise.all([
        adminFetch<{ overview: typeof overview; items: SubscriptionItem[] }>(
          `/api/admin/subscriptions?${qs.toString()}`
        ),
        adminFetch<{ plans: PlanItem[] }>("/api/admin/plans"),
        adminFetch<{ items: { id: string; ownerCode: string; fullName: string }[] }>(
          "/api/admin/owners?pageSize=100"
        ),
      ]);

      setOverview(subRes.overview);
      setItems(subRes.items);
      setPlans(planRes.plans);
      const monthly = planRes.plans.find((p) => p.code === "monthly") ?? planRes.plans[0];
      if (monthly) {
        setDefaultTrialInput(String(monthly.trialDays ?? 14));
      }
      setOwners(ownerRes.items);
      if (ownerRes.items[0] && !newOwnerId) setNewOwnerId(ownerRes.items[0].id);
      if (planRes.plans[0] && !newPlanId) setNewPlanId(planRes.plans[0].id);
    } catch (err) {
      setError(err instanceof ClientApiError ? err.message : "Failed to load subscriptions");
    } finally {
      setLoading(false);
    }
  }, [statusFilter, search, newOwnerId, newPlanId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function runExpiryCheck() {
    try {
      await adminFetch("/api/admin/jobs/check-expiries", { method: "POST" });
      await loadData();
    } catch (err) {
      setError(err instanceof ClientApiError ? err.message : "Failed to run expiry check");
    }
  }

  async function handleCreateSub(e: React.FormEvent) {
    e.preventDefault();
    try {
      await adminFetch("/api/admin/subscriptions", {
        method: "POST",
        body: JSON.stringify({
          ownerId: newOwnerId,
          planId: newPlanId,
          status: newStatus,
          couponCode: newCoupon.trim() || undefined,
        }),
      });
      setCreateOpen(false);
      setNewCoupon("");
      await loadData();
    } catch (err) {
      setError(err instanceof ClientApiError ? err.message : "Failed to create subscription");
    }
  }

  async function extendSub(sub: SubscriptionItem) {
    const isTrial = sub.status === "free_trial" || sub.amountInPaise === 0;
    const days = window.prompt(
      isTrial
        ? `Increase trial days for ${sub.ownerName} by how many days?`
        : `Extend subscription for ${sub.ownerName} by how many days?`,
      isTrial ? "14" : "30"
    );
    if (!days || Number.isNaN(Number(days))) return;
    try {
      await adminFetch(`/api/admin/subscriptions/${sub.id}/extend`, {
        method: "POST",
        body: JSON.stringify({
          extendDays: Number(days),
          asTrial: isTrial,
          reason: isTrial ? "Admin increased trial days" : "Manual extension",
        }),
      });
      await loadData();
    } catch (err) {
      setError(err instanceof ClientApiError ? err.message : "Failed to extend subscription");
    }
  }

  async function saveDefaultTrialDays(e: React.FormEvent) {
    e.preventDefault();
    const monthly = plans.find((p) => p.code === "monthly") ?? plans[0];
    if (!monthly) return;
    setTrialSaving(true);
    setError(null);
    setTrialNotice(null);
    try {
      const days = Math.max(0, Math.min(365, Math.round(Number(defaultTrialInput) || 0)));
      await adminFetch(`/api/admin/plans/${monthly.id}`, {
        method: "PATCH",
        body: JSON.stringify({ trialDays: days }),
      });
      setTrialNotice(`Default registration trial updated to ${days} days on ${monthly.name}.`);
      await loadData();
    } catch (err) {
      setError(err instanceof ClientApiError ? err.message : "Failed to update default trial days");
    } finally {
      setTrialSaving(false);
    }
  }

  async function handleBulkExtendTrials(e: React.FormEvent) {
    e.preventDefault();
    const days = Math.round(Number(bulkExtendDays) || 0);
    if (days < 1) return;
    setTrialSaving(true);
    setError(null);
    setTrialNotice(null);
    try {
      const res = await adminFetch<{ updatedCount: number; extendDays: number }>(
        "/api/admin/subscriptions/extend-trials",
        {
          method: "POST",
          body: JSON.stringify({
            extendDays: days,
            includeExpiredTrials,
            reason: "Admin panel bulk trial extension",
          }),
        }
      );
      setTrialNotice(`Increased ${res.updatedCount} trial subscription(s) by +${res.extendDays} days.`);
      await loadData();
    } catch (err) {
      setError(err instanceof ClientApiError ? err.message : "Failed to increase existing trial days");
    } finally {
      setTrialSaving(false);
    }
  }

  async function cancelSub(id: string) {
    const reason = window.prompt("Enter cancellation reason:");
    if (!reason) return;
    try {
      await adminFetch(`/api/admin/subscriptions/${id}/cancel`, {
        method: "POST",
        body: JSON.stringify({ reason }),
      });
      await loadData();
    } catch (err) {
      setError(err instanceof ClientApiError ? err.message : "Failed to cancel subscription");
    }
  }

  async function activateSub(id: string) {
    try {
      await adminFetch(`/api/admin/subscriptions/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: "active" }),
      });
      await loadData();
    } catch (err) {
      setError(err instanceof ClientApiError ? err.message : "Failed to activate subscription");
    }
  }

  async function savePlanEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editPlan) return;
    try {
      await adminFetch(`/api/admin/plans/${editPlan.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          priceInPaise: Math.round(Number(planPriceRupees) * 100),
          trialDays: Number(planTrialDays),
        }),
      });
      setEditPlan(null);
      await loadData();
    } catch (err) {
      setError(err instanceof ClientApiError ? err.message : "Failed to update plan");
    }
  }

  return (
    <AdminShell>
      <PageHeader
        title="Subscription Management"
        subtitle="Backend-authoritative plans, trials, expiries, and renewals. Expired plans never delete local shop data."
        actions={
          <>
            <Button variant="outline" size="sm" onClick={runExpiryCheck}>
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Run Expiry Check</span>
            </Button>
            <Button size="sm" onClick={() => setCreateOpen(true)}>
              <Plus className="h-3.5 w-3.5" />
              <span>Assign Subscription / Trial</span>
            </Button>
          </>
        }
      />

      {error && <ErrorBanner message={error} />}
      {trialNotice && (
        <div className="rounded-lg border border-[var(--dx-lime-border)] bg-[var(--dx-card-secondary)] px-3.5 py-2.5 text-xs font-medium text-[var(--dx-lime-text)]">
          {trialNotice}
        </div>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
        <StatCard label="Total" value={overview.total} />
        <StatCard label="Active" value={overview.active} accent="lime" />
        <StatCard label="Expired" value={overview.expired} accent="danger" />
        <StatCard label="Cancelled" value={overview.cancelled} />
        <StatCard label="Trials" value={overview.trial} accent="yellow" />
        <StatCard label="Exp. 7 Days" value={overview.expiring7Days} accent="yellow" />
        <StatCard label="Exp. 30 Days" value={overview.expiring30Days} />
      </div>

      {/* Free Trial Configuration Card */}
      <Card>
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <form onSubmit={saveDefaultTrialDays} className="flex flex-wrap items-end gap-2.5">
            <div>
              <div className="text-xs font-semibold text-[var(--dx-text-primary)] mb-1">
                Default Free Trial Days (New Signups)
              </div>
              <div className="flex items-center gap-2">
                <Input
                  type="number"
                  min={0}
                  max={365}
                  value={defaultTrialInput}
                  onChange={(e) => setDefaultTrialInput(e.target.value)}
                  className="w-28"
                />
                <Button type="submit" size="sm" disabled={trialSaving}>
                  Save Trial Days
                </Button>
              </div>
            </div>
          </form>

          <form onSubmit={handleBulkExtendTrials} className="flex flex-wrap items-end gap-2.5">
            <div>
              <div className="text-xs font-semibold text-[var(--dx-text-primary)] mb-1">
                Increase Existing Free Trial Days (+Days)
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <Input
                  type="number"
                  min={1}
                  max={365}
                  value={bulkExtendDays}
                  onChange={(e) => setBulkExtendDays(e.target.value)}
                  className="w-24"
                />
                <label className="flex items-center gap-1.5 text-xs text-[var(--dx-text-secondary)] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={includeExpiredTrials}
                    onChange={(e) => setIncludeExpiredTrials(e.target.checked)}
                    className="rounded border-[var(--dx-border)]"
                  />
                  <span>Also reactivate expired trials</span>
                </label>
                <Button type="submit" size="sm" variant="outline" disabled={trialSaving}>
                  <CalendarPlus className="h-3.5 w-3.5" />
                  <span>Increase Trial Days</span>
                </Button>
              </div>
            </div>
          </form>
        </div>
      </Card>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {plans.map((p) => (
          <Card key={p.id} secondary className="flex items-center justify-between">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold text-[var(--dx-text-primary)]">{p.name}</span>
                <StatusBadge status={p.isActive ? "active" : "inactive"} />
              </div>
              <div className="mt-1 text-lg font-bold text-[var(--dx-lime-text)]">
                {formatInrFromPaise(p.priceInPaise)}{" "}
                <span className="text-xs font-normal text-[var(--dx-text-secondary)]">
                  / {p.durationDays} days
                </span>
              </div>
              <div className="text-[11px] text-[var(--dx-text-secondary)]">
                Code: {p.code} · Trial: {p.trialDays} days
              </div>
            </div>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setEditPlan(p);
                setPlanPriceRupees(String(p.priceInPaise / 100));
                setPlanTrialDays(String(p.trialDays));
              }}
            >
              Configure
            </Button>
          </Card>
        ))}
      </div>

      <Card>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 mb-4">
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search owner, email, or shop..."
          />
          <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="">All Subscription Statuses</option>
            <option value="active">Active</option>
            <option value="free_trial">Free Trial</option>
            <option value="expiring_soon">Expiring Soon</option>
            <option value="expired">Expired</option>
            <option value="cancelled">Cancelled</option>
            <option value="payment_pending">Payment Pending</option>
          </Select>
        </div>

        {loading ? (
          <LoadingState label="Loading subscriptions..." />
        ) : items.length === 0 ? (
          <EmptyState
            title="No subscriptions yet"
            description="Assign a subscription or free trial above, or wait for owners to purchase via Razorpay in the Android app."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[var(--dx-border)] text-[11px] text-[var(--dx-text-secondary)] uppercase">
                  <th className="py-2.5 px-3">Owner</th>
                  <th className="py-2.5 px-3">Shop</th>
                  <th className="py-2.5 px-3">Plan</th>
                  <th className="py-2.5 px-3">Amount</th>
                  <th className="py-2.5 px-3">Start</th>
                  <th className="py-2.5 px-3">Expiry</th>
                  <th className="py-2.5 px-3">Payment</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--dx-border)]">
                {items.map((sub) => (
                  <tr key={sub.id} className="hover:bg-[var(--dx-row-hover)]">
                    <td className="py-2.5 px-3">
                      <Link
                        href={`/owners/${sub.ownerId}`}
                        className="font-medium text-[var(--dx-text-primary)] hover:text-[var(--dx-lime-text)]"
                      >
                        {sub.ownerName}
                      </Link>
                      <div className="text-[10px] font-mono text-[var(--dx-text-secondary)]">
                        {sub.ownerCode}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-[var(--dx-text-primary)]">{sub.shopName}</td>
                    <td className="py-2.5 px-3 text-[var(--dx-text-primary)]">{sub.planName}</td>
                    <td className="py-2.5 px-3 font-medium text-[var(--dx-lime-text)]">
                      {formatInrFromPaise(sub.amountInPaise)}
                    </td>
                    <td className="py-2.5 px-3 text-[var(--dx-text-secondary)]">
                      {formatDate(sub.startDate)}
                    </td>
                    <td className="py-2.5 px-3 text-[var(--dx-text-primary)]">
                      {formatDate(sub.expiryDate)}
                    </td>
                    <td className="py-2.5 px-3">
                      <StatusBadge status={sub.paymentStatus} />
                    </td>
                    <td className="py-2.5 px-3">
                      <StatusBadge status={sub.status} />
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => extendSub(sub)}
                          className="rounded p-1.5 text-[var(--dx-text-secondary)] hover:bg-[var(--dx-hover)] hover:text-[var(--dx-lime-text)] cursor-pointer"
                          title={sub.status === "free_trial" || sub.amountInPaise === 0 ? "Increase trial days" : "Extend subscription"}
                        >
                          <CalendarPlus className="h-3.5 w-3.5" />
                        </button>
                        {sub.status !== "active" && (
                          <button
                            type="button"
                            onClick={() => activateSub(sub.id)}
                            className="rounded p-1.5 text-[var(--dx-text-secondary)] hover:bg-[var(--dx-hover)] hover:text-[var(--dx-lime-text)] cursor-pointer"
                            title="Activate subscription"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                        {sub.status !== "cancelled" && (
                          <button
                            type="button"
                            onClick={() => cancelSub(sub.id)}
                            className="rounded p-1.5 text-[var(--dx-text-secondary)] hover:bg-[var(--dx-danger-bg)] hover:text-[var(--dx-danger-text)] cursor-pointer"
                            title="Cancel subscription"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create Subscription / Grant Free Trial"
      >
        <form onSubmit={handleCreateSub} className="space-y-3">
          <div>
            <label className="block text-xs text-[var(--dx-text-secondary)] mb-1">Shop Owner</label>
            <Select value={newOwnerId} onChange={(e) => setNewOwnerId(e.target.value)} required>
              {owners.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.fullName} ({o.ownerCode})
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label className="block text-xs text-[var(--dx-text-secondary)] mb-1">Plan</label>
            <Select value={newPlanId} onChange={(e) => setNewPlanId(e.target.value)} required>
              {plans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} — {formatInrFromPaise(p.priceInPaise)}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label className="block text-xs text-[var(--dx-text-secondary)] mb-1">Initial Status</label>
            <Select value={newStatus} onChange={(e) => setNewStatus(e.target.value)}>
              <option value="active">Active</option>
              <option value="free_trial">Free Trial</option>
            </Select>
          </div>
          <div>
            <label className="block text-xs text-[var(--dx-text-secondary)] mb-1">
              Promotional Coupon (optional)
            </label>
            <Input
              value={newCoupon}
              onChange={(e) => setNewCoupon(e.target.value.toUpperCase())}
              placeholder="WELCOME50"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button type="submit">Create Subscription</Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(editPlan)}
        onClose={() => setEditPlan(null)}
        title={`Configure ${editPlan?.name || "Plan"}`}
      >
        <form onSubmit={savePlanEdit} className="space-y-3">
          <div>
            <label className="block text-xs text-[var(--dx-text-secondary)] mb-1">Price (INR)</label>
            <Input
              type="number"
              min={0}
              required
              value={planPriceRupees}
              onChange={(e) => setPlanPriceRupees(e.target.value)}
            />
          </div>
          <div>
            <label className="block text-xs text-[var(--dx-text-secondary)] mb-1">
              Default Trial Days
            </label>
            <Input
              type="number"
              min={0}
              required
              value={planTrialDays}
              onChange={(e) => setPlanTrialDays(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setEditPlan(null)}>Cancel</Button>
            <Button type="submit">Save Plan Settings</Button>
          </div>
        </form>
      </Modal>
    </AdminShell>
  );
}
