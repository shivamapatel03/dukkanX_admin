"use client";

import React, { useEffect, useState, useCallback } from "react";
import { AdminShell } from "@/components/layout/AdminShell";
import {
  Button,
  Card,
  ErrorBanner,
  Input,
  LoadingState,
  PageHeader,
  StatCard,
} from "@/components/ui/primitives";
import { CompactBarChart, SegmentedComparisonBar } from "@/components/charts/DukaanCharts";
import { adminFetch, ClientApiError } from "@/lib/admin-client";
import { formatInrFromPaise } from "@/lib/utils";

interface AnalyticsPayload {
  metrics: {
    totalRegisteredOwners: number;
    newRegistrations: number;
    activeOwners: number;
    monthlySubscriptionRevenueInPaise: number;
    yearlySubscriptionRevenueInPaise: number;
    totalCollectedPaymentsInPaise: number;
    refundsInPaise: number;
    refundCount: number;
    renewalRatePercent: number;
    cancellationRatePercent: number;
    expiredSubscriptions: number;
    trialToPaidConversionPercent: number;
    paymentSuccessRatePercent: number;
  };
  charts: {
    monthlyRevenue: { label: string; revenueInPaise: number }[];
    registrationGrowth: { label: string; count: number }[];
    subscriptionDistribution: { status: string; count: number }[];
    paymentOutcome: { successful: number; failed: number; refunded: number };
    planPopularity: { planCode: string; planName: string; count: number }[];
  };
}

export default function AnalyticsPage() {
  const [range, setRange] = useState<"today" | "7d" | "30d" | "90d" | "custom">("30d");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [data, setData] = useState<AnalyticsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({ range });
      if (range === "custom" && fromDate && toDate) {
        qs.set("from", new Date(fromDate).toISOString());
        qs.set("to", new Date(`${toDate}T23:59:59Z`).toISOString());
      }
      const res = await adminFetch<AnalyticsPayload>(
        `/api/admin/dashboard/analytics?${qs.toString()}`
      );
      setData(res);
    } catch (err) {
      setError(err instanceof ClientApiError ? err.message : "Failed to load analytics");
    } finally {
      setLoading(false);
    }
  }, [range, fromDate, toDate]);

  useEffect(() => {
    if (range !== "custom" || (fromDate && toDate)) {
      loadAnalytics();
    }
  }, [range, fromDate, toDate, loadAnalytics]);

  return (
    <AdminShell>
      <PageHeader
        title="Platform Analytics"
        subtitle="Computed directly from Neon PostgreSQL subscription, owner, and Razorpay records"
        actions={
          <div className="flex flex-wrap items-center gap-1.5">
            {(["today", "7d", "30d", "90d", "custom"] as const).map((preset) => (
              <Button
                key={preset}
                size="sm"
                variant={range === preset ? "primary" : "outline"}
                onClick={() => setRange(preset)}
              >
                {preset === "today"
                  ? "Today"
                  : preset === "7d"
                    ? "Last 7 Days"
                    : preset === "30d"
                      ? "Last 30 Days"
                      : preset === "90d"
                        ? "Last 90 Days"
                        : "Custom"}
              </Button>
            ))}
          </div>
        }
      />

      {range === "custom" && (
        <Card secondary className="flex flex-wrap items-end gap-3">
          <div>
            <label className="block text-[11px] text-[var(--dx-text-secondary)] mb-1">From</label>
            <Input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
          </div>
          <div>
            <label className="block text-[11px] text-[var(--dx-text-secondary)] mb-1">To</label>
            <Input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} />
          </div>
          <Button size="sm" onClick={loadAnalytics}>Apply Range</Button>
        </Card>
      )}

      {error && <ErrorBanner message={error} />}

      {loading && !data ? (
        <LoadingState label="Aggregating platform metrics..." />
      ) : data ? (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
            <StatCard label="Total Registered Owners" value={data.metrics.totalRegisteredOwners} />
            <StatCard label="New Registrations" value={data.metrics.newRegistrations} accent="yellow" />
            <StatCard label="Active Owners" value={data.metrics.activeOwners} accent="lime" />
            <StatCard
              label="Total Collected"
              value={formatInrFromPaise(data.metrics.totalCollectedPaymentsInPaise)}
              accent="lime"
            />
            <StatCard
              label="Monthly Plan Revenue"
              value={formatInrFromPaise(data.metrics.monthlySubscriptionRevenueInPaise)}
            />
            <StatCard
              label="Yearly Plan Revenue"
              value={formatInrFromPaise(data.metrics.yearlySubscriptionRevenueInPaise)}
            />
            <StatCard
              label="Refunds"
              value={formatInrFromPaise(data.metrics.refundsInPaise)}
              sublabel={`${data.metrics.refundCount} refunded txns`}
              accent="danger"
            />
            <StatCard
              label="Expired Subscriptions"
              value={data.metrics.expiredSubscriptions}
              accent="danger"
            />
            <StatCard
              label="Renewal Rate"
              value={`${data.metrics.renewalRatePercent}%`}
              accent="lime"
            />
            <StatCard
              label="Cancellation Rate"
              value={`${data.metrics.cancellationRatePercent}%`}
            />
            <StatCard
              label="Trial-to-Paid Conversion"
              value={`${data.metrics.trialToPaidConversionPercent}%`}
              accent="yellow"
            />
            <StatCard
              label="Payment Success Rate"
              value={`${data.metrics.paymentSuccessRatePercent}%`}
              accent="lime"
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <Card>
              <h2 className="text-sm font-semibold text-[var(--dx-text-primary)] mb-2">
                Monthly Revenue (INR)
              </h2>
              <CompactBarChart
                data={data.charts.monthlyRevenue.map((m) => ({
                  label: m.label,
                  value: Math.round(m.revenueInPaise / 100),
                }))}
                color="var(--dx-chart-lime)"
                formatValue={(v) => `₹${v.toLocaleString("en-IN")}`}
              />
            </Card>

            <Card>
              <h2 className="text-sm font-semibold text-[var(--dx-text-primary)] mb-2">
                Registration Growth
              </h2>
              <CompactBarChart
                data={data.charts.registrationGrowth.map((r) => ({
                  label: r.label,
                  value: r.count,
                }))}
                color="var(--dx-chart-yellow)"
              />
            </Card>

            <Card>
              <h2 className="text-sm font-semibold text-[var(--dx-text-primary)] mb-2">
                Subscription Distribution
              </h2>
              <SegmentedComparisonBar
                segments={data.charts.subscriptionDistribution.map((s) => ({
                  label: s.status.replace(/_/g, " "),
                  value: s.count,
                  color:
                    s.status === "active"
                      ? "var(--dx-chart-lime)"
                      : s.status === "free_trial" || s.status === "expiring_soon"
                        ? "var(--dx-chart-yellow)"
                        : "var(--dx-chart-danger)",
                }))}
              />
            </Card>

            <Card>
              <h2 className="text-sm font-semibold text-[var(--dx-text-primary)] mb-2">
                Plan Popularity & Payment Success
              </h2>
              <div className="space-y-3">
                <SegmentedComparisonBar
                  segments={[
                    { label: "Successful", value: data.charts.paymentOutcome.successful, color: "var(--dx-chart-lime)" },
                    { label: "Failed", value: data.charts.paymentOutcome.failed, color: "var(--dx-chart-danger)" },
                    { label: "Refunded", value: data.charts.paymentOutcome.refunded, color: "var(--dx-chart-yellow)" },
                  ]}
                />
                <div className="grid grid-cols-2 gap-2">
                  {data.charts.planPopularity.map((p) => (
                    <div
                      key={p.planCode}
                      className="rounded-lg border border-[var(--dx-border)] bg-[var(--dx-card-secondary)] px-3 py-2 text-xs flex justify-between"
                    >
                      <span className="text-[var(--dx-text-secondary)]">{p.planName}</span>
                      <span className="font-semibold text-[var(--dx-text-primary)]">{p.count}</span>
                    </div>
                  ))}
                </div>
              </div>
            </Card>
          </div>
        </>
      ) : null}
    </AdminShell>
  );
}
