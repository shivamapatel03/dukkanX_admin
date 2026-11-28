"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { Download, Eye, RotateCcw, Search } from "lucide-react";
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
import { formatDateTime, formatInrFromPaise } from "@/lib/utils";

interface PaymentItem {
  id: string;
  transactionRef: string;
  ownerId: string;
  ownerCode: string;
  ownerName: string;
  subscriptionId: string | null;
  planName: string;
  amountInPaise: number;
  currency: string;
  paymentMethod: string;
  status: string;
  razorpayOrderId: string | null;
  razorpayPaymentId: string | null;
  razorpayRefundId: string | null;
  paidAt: string | null;
  createdAt: string;
}

export default function PaymentsPage() {
  const [items, setItems] = useState<PaymentItem[]>([]);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selected, setSelected] = useState<PaymentItem | null>(null);
  const [refundTarget, setRefundTarget] = useState<PaymentItem | null>(null);
  const [refundReason, setRefundReason] = useState("");

  const loadPayments = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set("search", search.trim());
      if (status) qs.set("status", status);
      if (from) qs.set("from", new Date(from).toISOString());
      if (to) qs.set("to", new Date(to).toISOString());

      const res = await adminFetch<{ items: PaymentItem[] }>(
        `/api/admin/payments?${qs.toString()}`
      );
      setItems(res.items);
    } catch (err) {
      setError(err instanceof ClientApiError ? err.message : "Failed to load payments");
    } finally {
      setLoading(false);
    }
  }, [search, status, from, to]);

  useEffect(() => {
    loadPayments();
  }, [loadPayments]);

  async function processRefund(e: React.FormEvent) {
    e.preventDefault();
    if (!refundTarget) return;
    try {
      await adminFetch(`/api/admin/payments/${refundTarget.id}/refund`, {
        method: "POST",
        body: JSON.stringify({ reason: refundReason }),
      });
      setRefundTarget(null);
      setRefundReason("");
      await loadPayments();
    } catch (err) {
      setError(err instanceof ClientApiError ? err.message : "Refund failed");
    }
  }

  function downloadCsv() {
    const qs = new URLSearchParams({ export: "csv" });
    if (search.trim()) qs.set("search", search.trim());
    if (status) qs.set("status", status);
    window.location.href = `/api/admin/payments?${qs.toString()}`;
  }

  return (
    <AdminShell>
      <PageHeader
        title="Razorpay Payments"
        subtitle="Server-verified payment transactions, webhook idempotency, and authorized refunds"
        actions={
          <Button variant="outline" size="sm" onClick={downloadCsv}>
            <Download className="h-3.5 w-3.5" />
            <span>Download Report (CSV)</span>
          </Button>
        }
      />

      {error && <ErrorBanner message={error} />}

      <Card>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 mb-4">
          <div className="relative">
            <Search className="h-3.5 w-3.5 text-[var(--dx-text-secondary)] absolute left-3 top-2.5 pointer-events-none" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search txn, Razorpay ID, owner..."
              className="pl-8"
            />
          </div>
          <Select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">All Payment Statuses</option>
            <option value="successful">Successful</option>
            <option value="pending">Pending</option>
            <option value="failed">Failed</option>
            <option value="refunded">Refunded</option>
          </Select>
          <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </div>

        {loading ? (
          <LoadingState label="Loading payment transactions..." />
        ) : items.length === 0 ? (
          <EmptyState
            title="No payment transactions found"
            description="Subscription payments created by DukaanX owners via Razorpay will appear here."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[var(--dx-border)] text-[11px] text-[var(--dx-text-secondary)] uppercase">
                  <th className="py-2.5 px-3">Transaction ID</th>
                  <th className="py-2.5 px-3">Owner</th>
                  <th className="py-2.5 px-3">Plan</th>
                  <th className="py-2.5 px-3">Amount</th>
                  <th className="py-2.5 px-3">Method</th>
                  <th className="py-2.5 px-3">Razorpay Ref</th>
                  <th className="py-2.5 px-3">Date</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--dx-border)]">
                {items.map((p) => (
                  <tr key={p.id} className="hover:bg-[var(--dx-row-hover)]">
                    <td className="py-2.5 px-3 font-mono text-[11px] text-[var(--dx-lime-text)]">
                      {p.transactionRef}
                    </td>
                    <td className="py-2.5 px-3">
                      <Link
                        href={`/owners/${p.ownerId}`}
                        className="font-medium text-[var(--dx-text-primary)] hover:underline"
                      >
                        {p.ownerName}
                      </Link>
                      <div className="text-[10px] font-mono text-[var(--dx-text-secondary)]">
                        {p.ownerCode}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-[var(--dx-text-primary)]">{p.planName}</td>
                    <td className="py-2.5 px-3 font-semibold text-[var(--dx-text-primary)]">
                      {formatInrFromPaise(p.amountInPaise)}
                    </td>
                    <td className="py-2.5 px-3 uppercase text-[11px] text-[var(--dx-text-secondary)]">
                      {p.paymentMethod}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[11px] text-[var(--dx-text-secondary)]">
                      {p.razorpayPaymentId || p.razorpayOrderId || "—"}
                    </td>
                    <td className="py-2.5 px-3 text-[var(--dx-text-secondary)]">
                      {formatDateTime(p.paidAt || p.createdAt)}
                    </td>
                    <td className="py-2.5 px-3">
                      <StatusBadge status={p.status} />
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => setSelected(p)}
                          className="rounded p-1.5 text-[var(--dx-text-secondary)] hover:bg-[var(--dx-hover)] hover:text-[var(--dx-text-primary)] cursor-pointer"
                          title="View details"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </button>
                        {p.status === "successful" && p.razorpayPaymentId && (
                          <button
                            type="button"
                            onClick={() => setRefundTarget(p)}
                            className="rounded p-1.5 text-[var(--dx-text-secondary)] hover:bg-[var(--dx-danger-bg)] hover:text-[var(--dx-danger-text)] cursor-pointer"
                            title="Process refund"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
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
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={`Transaction ${selected?.transactionRef || ""}`}
      >
        {selected && (
          <dl className="space-y-2 text-xs">
            <div className="flex justify-between">
              <dt className="text-[var(--dx-text-secondary)]">Owner</dt>
              <dd className="text-[var(--dx-text-primary)]">
                {selected.ownerName} ({selected.ownerCode})
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-[var(--dx-text-secondary)]">Plan</dt>
              <dd className="text-[var(--dx-text-primary)]">{selected.planName}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-[var(--dx-text-secondary)]">Amount</dt>
              <dd className="text-[var(--dx-lime-text)] font-semibold">
                {formatInrFromPaise(selected.amountInPaise)} ({selected.currency})
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-[var(--dx-text-secondary)]">Status</dt>
              <dd><StatusBadge status={selected.status} /></dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-[var(--dx-text-secondary)]">Razorpay Order ID</dt>
              <dd className="font-mono text-[var(--dx-text-primary)]">
                {selected.razorpayOrderId || "—"}
              </dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-[var(--dx-text-secondary)]">Razorpay Payment ID</dt>
              <dd className="font-mono text-[var(--dx-text-primary)]">
                {selected.razorpayPaymentId || "—"}
              </dd>
            </div>
            {selected.razorpayRefundId && (
              <div className="flex justify-between">
                <dt className="text-[var(--dx-text-secondary)]">Razorpay Refund ID</dt>
                <dd className="font-mono text-[var(--dx-danger-text)]">{selected.razorpayRefundId}</dd>
              </div>
            )}
          </dl>
        )}
      </Modal>

      <Modal
        open={Boolean(refundTarget)}
        onClose={() => setRefundTarget(null)}
        title="Process Razorpay Refund"
        subtitle={`Refund ${formatInrFromPaise(refundTarget?.amountInPaise)} to ${refundTarget?.ownerName}`}
      >
        <form onSubmit={processRefund} className="space-y-3">
          <div>
            <label className="block text-xs text-[var(--dx-text-secondary)] mb-1">Refund Reason</label>
            <Textarea
              required
              rows={3}
              value={refundReason}
              onChange={(e) => setRefundReason(e.target.value)}
              placeholder="Explain why this payment is being refunded..."
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" onClick={() => setRefundTarget(null)}>Cancel</Button>
            <Button type="submit" variant="danger">Confirm Refund</Button>
          </div>
        </form>
      </Modal>
    </AdminShell>
  );
}
