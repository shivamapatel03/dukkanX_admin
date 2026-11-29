"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Users,
  UserCheck,
  CreditCard,
  AlertTriangle,
  IndianRupee,
  Receipt,
  UserPlus,
  Clock,
  Shield,
  RefreshCw,
} from "lucide-react";
import { AdminShell } from "@/components/layout/AdminShell";
import {
  Button,
  Card,
  ErrorBanner,
  LoadingState,
  PageHeader,
  StatCard,
  StatusBadge,
} from "@/components/ui/primitives";
import { CompactBarChart, SegmentedComparisonBar } from "@/components/charts/DukaanCharts";
import { adminFetch, ClientApiError } from "@/lib/admin-client";
import { formatDateTime, formatInrFromPaise } from "@/lib/utils";

interface OverviewData {
  kpis: {
    totalShopOwners: number;
    activeOwners: number;
    activeSubscriptions: number;
    expiredSubscriptions: number;
    monthlyRevenueInPaise: number;
    totalPayments: number;
    newRegistrations: number;
    expiringSoon: number;
    openSupportTickets: number;
    activeDevices: number;
  };
  charts: {
    monthlyRevenue: { month: string; label: string; revenueInPaise: number; successCount: number; failedCount: number }[];
    newRegistrations: { month: string; label: string; registrations: number }[];
    subscriptionSplit: { active: number; expired: number; expiringSoon: number };
    subscriptionGrowth: { month: string; label: string; total: number; active: number }[];
    paymentOutcome: { successful: number; failed: number; pending: number };
  };
  recentActivity: {
    id: string;
    source: "owner" | "admin";
    type: string;
    title: string;
    description: string;
    createdAt: string;
  }[];
}

export default function OverviewPage() {
  const [data, setData] = useState<OverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function loadOverview() {
    setLoading(true);
    setError(null);
    try {
      const res = await adminFetch<OverviewData>("/api/admin/dashboard/overview");
      setData(res);
    } catch (err) {
      setError(err instanceof ClientApiError ? err.message : "Failed to load dashboard overview");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadOverview();
  }, []);

  return (
    <AdminShell>
      <PageHeader
        title="Platform Overview"
        subtitle="Real-time Neon PostgreSQL metrics for DukaanX shop owners, subscriptions, and payments"
        actions={
          <>
            <Button variant="outline" size="sm" onClick={loadOverview} disabled={loading}>
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Refresh</span>
            </Button>
            <Link href="/banners">
              <Button variant="outline" size="sm">
                App Banners
              </Button>
            </Link>
            <Link href="/notifications">
              <Button variant="primary" size="sm">
                Send Notification
              </Button>
            </Link>
          </>
        }
      />

      <div className="flex items-center gap-2 rounded-lg border border-[var(--dx-border)] bg-[var(--dx-card-secondary)] px-3 py-2 text-[11px] text-[var(--dx-text-secondary)]">
        <Shield className="h-3.5 w-3.5 text-[var(--dx-lime-text)] shrink-0" />
        <span>
          Offline-First Privacy Enforced: This dashboard tracks platform accounts, subscriptions, payments, devices, and support only. Retail products, bills, and customer records stay strictly inside each shop&apos;s Android Room database.
        </span>
      </div>

      {error && <ErrorBanner message={error} />}

      {loading && !data ? (
        <LoadingState label="Querying Neon PostgreSQL overview..." />
      ) : data ? (
        <>
          {/* 8 Required KPI Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <StatCard
              label="Total Shop Owners"
              value={data.kpis.totalShopOwners}
              sublabel="Registered accounts"
              icon={<Users className="h-4 w-4" />}
            />
            <StatCard
              label="Active Owners"
              value={data.kpis.activeOwners}
              sublabel="Verified & unblocked"
              accent="lime"
              icon={<UserCheck className="h-4 w-4 text-[var(--dx-lime-text)]" />}
            />
            <StatCard
              label="Active Subscriptions"
              value={data.kpis.activeSubscriptions}
              sublabel="Active + trial accounts"
              accent="lime"
              icon={<CreditCard className="h-4 w-4 text-[var(--dx-lime-text)]" />}
            />
            <StatCard
              label="Expired Subscriptions"
              value={data.kpis.expiredSubscriptions}
              sublabel="Needs renewal"
              accent="danger"
              icon={<AlertTriangle className="h-4 w-4 text-[var(--dx-danger-text)]" />}
            />
            <StatCard
              label="Monthly Revenue"
              value={formatInrFromPaise(data.kpis.monthlyRevenueInPaise)}
              sublabel="Current month captured"
              accent="lime"
              icon={<IndianRupee className="h-4 w-4 text-[var(--dx-lime-text)]" />}
            />
            <StatCard
              label="Total Payments"
              value={data.kpis.totalPayments}
              sublabel="Successful Razorpay txns"
              icon={<Receipt className="h-4 w-4" />}
            />
            <StatCard
              label="New Registrations"
              value={data.kpis.newRegistrations}
              sublabel="Last 30 days"
              accent="yellow"
              icon={<UserPlus className="h-4 w-4 text-[var(--dx-yellow-text)]" />}
            />
            <StatCard
              label="Expiring Soon"
              value={data.kpis.expiringSoon}
              sublabel="Within next 7 days"
              accent="yellow"
              icon={<Clock className="h-4 w-4 text-[var(--dx-yellow-text)]" />}
            />
          </div>

          {/* 5 Required Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <Card>
              <div className="mb-3 flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-semibold text-[var(--dx-text-primary)]">
                    Monthly Subscription Revenue
                  </h2>
                  <p className="text-[11px] text-[var(--dx-text-secondary)]">
                    Captured INR across last 6 months
                  </p>
                </div>
                <span className="text-[11px] font-medium text-[var(--dx-lime-text)]">INR</span>
              </div>
              <CompactBarChart
                data={data.charts.monthlyRevenue.map((m) => ({
                  label: m.label,
                  value: Math.round(m.revenueInPaise / 100),
                }))}
                color="var(--dx-chart-lime)"
                formatValue={(v) => `₹${v.toLocaleString("en-IN")}`}
                emptyLabel="No payment transactions yet"
              />
            </Card>

            <Card>
              <div className="mb-3 flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-semibold text-[var(--dx-text-primary)]">
                    New Shop Registrations
                  </h2>
                  <p className="text-[11px] text-[var(--dx-text-secondary)]">
                    Owner signups by month
                  </p>
                </div>
                <span className="text-[11px] font-medium text-[var(--dx-yellow-text)]">Owners</span>
              </div>
              <CompactBarChart
                data={data.charts.newRegistrations.map((r) => ({
                  label: r.label,
                  value: r.registrations,
                }))}
                color="var(--dx-chart-yellow)"
                emptyLabel="No registrations recorded yet"
              />
            </Card>

            <Card>
              <div className="mb-3">
                <h2 className="text-sm font-semibold text-[var(--dx-text-primary)]">
                  Monthly Subscription Growth
                </h2>
                <p className="text-[11px] text-[var(--dx-text-secondary)]">
                  Total created vs active subscriptions
                </p>
              </div>
              <CompactBarChart
                data={data.charts.subscriptionGrowth.map((g) => ({
                  label: g.label,
                  value: g.total,
                  secondaryValue: g.active,
                }))}
                color="var(--dx-chart-lime)"
                secondaryColor="var(--dx-chart-yellow)"
                emptyLabel="No subscriptions created yet"
              />
            </Card>

            <div className="space-y-4">
              <Card>
                <div className="mb-3">
                  <h2 className="text-sm font-semibold text-[var(--dx-text-primary)]">
                    Active vs Expired Subscriptions
                  </h2>
                  <p className="text-[11px] text-[var(--dx-text-secondary)]">
                    Current platform subscription health
                  </p>
                </div>
                <SegmentedComparisonBar
                  segments={[
                    { label: "Active", value: data.charts.subscriptionSplit.active, color: "var(--dx-chart-lime)" },
                    { label: "Expiring Soon", value: data.charts.subscriptionSplit.expiringSoon, color: "var(--dx-chart-yellow)" },
                    { label: "Expired", value: data.charts.subscriptionSplit.expired, color: "var(--dx-chart-danger)" },
                  ]}
                />
              </Card>

              <Card>
                <div className="mb-3">
                  <h2 className="text-sm font-semibold text-[var(--dx-text-primary)]">
                    Payment Success vs Failure
                  </h2>
                  <p className="text-[11px] text-[var(--dx-text-secondary)]">
                    Razorpay payment verification breakdown
                  </p>
                </div>
                <SegmentedComparisonBar
                  segments={[
                    { label: "Successful", value: data.charts.paymentOutcome.successful, color: "var(--dx-chart-lime)" },
                    { label: "Pending", value: data.charts.paymentOutcome.pending, color: "var(--dx-chart-yellow)" },
                    { label: "Failed", value: data.charts.paymentOutcome.failed, color: "var(--dx-chart-danger)" },
                  ]}
                />
              </Card>
            </div>
          </div>

          {/* Recent Platform Activity */}
          <Card>
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold text-[var(--dx-text-primary)]">
                  Recent Platform Activity
                </h2>
                <p className="text-[11px] text-[var(--dx-text-secondary)]">
                  Registrations, subscription renewals, payment events, and admin actions
                </p>
              </div>
              <Link href="/activity-logs" className="text-xs text-[var(--dx-lime-text)] hover:underline">
                View audit logs
              </Link>
            </div>

            {data.recentActivity.length === 0 ? (
              <div className="rounded-lg border border-[var(--dx-border)] bg-[var(--dx-card-secondary)] p-6 text-center text-xs text-[var(--dx-text-secondary)]">
                No platform events recorded yet. Activity will appear here as owners sign up or admins take actions.
              </div>
            ) : (
              <div className="divide-y divide-[var(--dx-border)] rounded-lg border border-[var(--dx-border)] bg-[var(--dx-card-secondary)]">
                {data.recentActivity.map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <StatusBadge status={item.type} />
                        <span className="font-medium text-[var(--dx-text-primary)] truncate">
                          {item.title}
                        </span>
                      </div>
                      <p className="mt-1 text-[var(--dx-text-secondary)]">{item.description}</p>
                    </div>
                    <span className="text-[11px] text-[var(--dx-text-muted)] shrink-0">
                      {formatDateTime(item.createdAt)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </>
      ) : null}
    </AdminShell>
  );
}
