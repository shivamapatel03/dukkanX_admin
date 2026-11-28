"use client";

import React, { useEffect, useState, useCallback } from "react";
import { Plus, Power } from "lucide-react";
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
} from "@/components/ui/primitives";
import { adminFetch, ClientApiError } from "@/lib/admin-client";
import { formatDate, formatInrFromPaise } from "@/lib/utils";

interface CouponItem {
  id: string;
  code: string;
  title: string;
  campaignType: string;
  discountType: "percentage" | "fixed";
  discountValue: number;
  usageLimit: number | null;
  usedCount: number;
  eligiblePlanCodes: string[];
  startDate: string;
  expiryDate: string;
  isActive: boolean;
}

export default function CouponsPage() {
  const [items, setItems] = useState<CouponItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  const [code, setCode] = useState("");
  const [title, setTitle] = useState("");
  const [campaignType, setCampaignType] = useState("promotional");
  const [discountType, setDiscountType] = useState<"percentage" | "fixed">("percentage");
  const [discountValue, setDiscountValue] = useState("20");
  const [usageLimit, setUsageLimit] = useState("100");
  const [eligiblePlan, setEligiblePlan] = useState("all");
  const [startDate, setStartDate] = useState(new Date().toISOString().slice(0, 10));
  const [expiryDate, setExpiryDate] = useState(
    new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
  );

  const loadCoupons = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminFetch<{ items: CouponItem[] }>("/api/admin/coupons");
      setItems(res.items);
    } catch (err) {
      setError(err instanceof ClientApiError ? err.message : "Failed to load coupons");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCoupons();
  }, [loadCoupons]);

  async function createCoupon(e: React.FormEvent) {
    e.preventDefault();
    try {
      const numericDiscount =
        discountType === "fixed"
          ? Math.round(Number(discountValue) * 100)
          : Math.round(Number(discountValue));

      await adminFetch("/api/admin/coupons", {
        method: "POST",
        body: JSON.stringify({
          code,
          title,
          campaignType,
          discountType,
          discountValue: numericDiscount,
          usageLimit: usageLimit ? Number(usageLimit) : null,
          eligiblePlanCodes: eligiblePlan === "all" ? [] : [eligiblePlan],
          startDate: new Date(startDate).toISOString(),
          expiryDate: new Date(`${expiryDate}T23:59:59Z`).toISOString(),
          isActive: true,
        }),
      });
      setModalOpen(false);
      setCode("");
      setTitle("");
      await loadCoupons();
    } catch (err) {
      setError(err instanceof ClientApiError ? err.message : "Failed to create coupon");
    }
  }

  async function toggleActive(c: CouponItem) {
    try {
      await adminFetch(`/api/admin/coupons/${c.id}`, {
        method: "PATCH",
        body: JSON.stringify({ isActive: !c.isActive }),
      });
      await loadCoupons();
    } catch (err) {
      setError(err instanceof ClientApiError ? err.message : "Failed to toggle coupon");
    }
  }

  return (
    <AdminShell>
      <PageHeader
        title="Offers & Coupons"
        subtitle="Manage promotional campaigns, renewal discounts, and annual plan offers"
        actions={
          <Button size="sm" onClick={() => setModalOpen(true)}>
            <Plus className="h-3.5 w-3.5" />
            <span>Create Coupon</span>
          </Button>
        }
      />

      {error && <ErrorBanner message={error} />}

      <Card>
        {loading ? (
          <LoadingState label="Loading offers and coupons..." />
        ) : items.length === 0 ? (
          <EmptyState
            title="No coupons configured"
            description="Create a promotional code or renewal discount for Monthly or Yearly plans."
            action={
              <Button size="sm" onClick={() => setModalOpen(true)}>
                Create First Coupon
              </Button>
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[var(--dx-border)] text-[11px] text-[var(--dx-text-secondary)] uppercase">
                  <th className="py-2.5 px-3">Code</th>
                  <th className="py-2.5 px-3">Campaign</th>
                  <th className="py-2.5 px-3">Discount</th>
                  <th className="py-2.5 px-3">Plans</th>
                  <th className="py-2.5 px-3">Usage</th>
                  <th className="py-2.5 px-3">Validity</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--dx-border)]">
                {items.map((c) => (
                  <tr key={c.id} className="hover:bg-[var(--dx-row-hover)]">
                    <td className="py-2.5 px-3 font-mono font-semibold text-[var(--dx-lime-text)]">
                      {c.code}
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="text-[var(--dx-text-primary)] font-medium">{c.title}</div>
                      <div className="text-[11px] text-[var(--dx-text-secondary)]">
                        {c.campaignType.replace(/_/g, " ")}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 font-semibold text-[var(--dx-yellow-text)]">
                      {c.discountType === "percentage"
                        ? `${c.discountValue}% OFF`
                        : `${formatInrFromPaise(c.discountValue)} OFF`}
                    </td>
                    <td className="py-2.5 px-3 text-[var(--dx-text-secondary)]">
                      {c.eligiblePlanCodes.length === 0 ? "All Plans" : c.eligiblePlanCodes.join(", ")}
                    </td>
                    <td className="py-2.5 px-3 text-[var(--dx-text-primary)]">
                      {c.usedCount} / {c.usageLimit ?? "∞"}
                    </td>
                    <td className="py-2.5 px-3 text-[var(--dx-text-secondary)]">
                      {formatDate(c.startDate)} – {formatDate(c.expiryDate)}
                    </td>
                    <td className="py-2.5 px-3">
                      <StatusBadge status={c.isActive ? "active" : "cancelled"} />
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => toggleActive(c)}
                        className="rounded p-1.5 text-[var(--dx-text-secondary)] hover:bg-[var(--dx-hover)] hover:text-[var(--dx-text-primary)] cursor-pointer"
                        title={c.isActive ? "Deactivate coupon" : "Activate coupon"}
                      >
                        <Power className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Create Offer / Coupon">
        <form onSubmit={createCoupon} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-[var(--dx-text-secondary)] mb-1">
                Coupon Code
              </label>
              <Input
                required
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder="DUKAAN50"
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--dx-text-secondary)] mb-1">
                Campaign Type
              </label>
              <Select value={campaignType} onChange={(e) => setCampaignType(e.target.value)}>
                <option value="promotional">Promotional</option>
                <option value="free_trial">Free Trial Offer</option>
                <option value="renewal_discount">Renewal Discount</option>
                <option value="annual_special">Annual Special</option>
              </Select>
            </div>
          </div>

          <div>
            <label className="block text-xs text-[var(--dx-text-secondary)] mb-1">
              Campaign Title
            </label>
            <Input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Diwali Annual Renewal Discount"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-[var(--dx-text-secondary)] mb-1">
                Discount Type
              </label>
              <Select
                value={discountType}
                onChange={(e) => setDiscountType(e.target.value as "percentage" | "fixed")}
              >
                <option value="percentage">Percentage (%)</option>
                <option value="fixed">Fixed Amount (INR)</option>
              </Select>
            </div>
            <div>
              <label className="block text-xs text-[var(--dx-text-secondary)] mb-1">
                {discountType === "percentage" ? "Discount %" : "Discount INR"}
              </label>
              <Input
                type="number"
                min={1}
                required
                value={discountValue}
                onChange={(e) => setDiscountValue(e.target.value)}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-[var(--dx-text-secondary)] mb-1">
                Eligible Plans
              </label>
              <Select value={eligiblePlan} onChange={(e) => setEligiblePlan(e.target.value)}>
                <option value="all">All Plans</option>
                <option value="monthly">Monthly Plan (₹29)</option>
                <option value="yearly">Yearly Plan (₹3,000)</option>
              </Select>
            </div>
            <div>
              <label className="block text-xs text-[var(--dx-text-secondary)] mb-1">
                Usage Limit
              </label>
              <Input
                type="number"
                min={1}
                value={usageLimit}
                onChange={(e) => setUsageLimit(e.target.value)}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-[var(--dx-text-secondary)] mb-1">
                Start Date
              </label>
              <Input type="date" required value={startDate} onChange={(e) => setStartDate(e.target.value)} />
            </div>
            <div>
              <label className="block text-xs text-[var(--dx-text-secondary)] mb-1">
                Expiry Date
              </label>
              <Input type="date" required value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit">Create Coupon</Button>
          </div>
        </form>
      </Modal>
    </AdminShell>
  );
}
