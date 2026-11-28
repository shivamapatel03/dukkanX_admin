"use client";

import React, { useEffect, useState, useCallback } from "react";
import { Lock, Search } from "lucide-react";
import { AdminShell } from "@/components/layout/AdminShell";
import {
  Card,
  EmptyState,
  ErrorBanner,
  Input,
  LoadingState,
  PageHeader,
  Select,
  StatusBadge,
} from "@/components/ui/primitives";
import { adminFetch, ClientApiError } from "@/lib/admin-client";
import { formatDateTime } from "@/lib/utils";

interface AuditLogItem {
  id: string;
  actorEmail: string | null;
  actionType: string;
  targetType: string;
  targetId: string | null;
  summary: string;
  ipAddress: string | null;
  createdAt: string;
}

export default function ActivityLogsPage() {
  const [items, setItems] = useState<AuditLogItem[]>([]);
  const [search, setSearch] = useState("");
  const [actionType, setActionType] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set("search", search.trim());
      if (actionType) qs.set("actionType", actionType);
      const res = await adminFetch<{ items: AuditLogItem[] }>(
        `/api/admin/activity-logs?${qs.toString()}`
      );
      setItems(res.items);
    } catch (err) {
      setError(err instanceof ClientApiError ? err.message : "Failed to load audit logs");
    } finally {
      setLoading(false);
    }
  }, [search, actionType]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  return (
    <AdminShell>
      <PageHeader
        title="Admin Activity Logs"
        subtitle="Immutable administrative audit trail (append-only; edit and deletion are permanently disabled)"
        actions={
          <div className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--dx-border)] bg-[var(--dx-card-secondary)] px-2.5 py-1.5 text-[11px] text-[var(--dx-yellow-text)]">
            <Lock className="h-3.5 w-3.5" />
            <span>Tamper-Protected Read-Only</span>
          </div>
        }
      />

      {error && <ErrorBanner message={error} />}

      <Card>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mb-4">
          <div className="relative">
            <Search className="h-3.5 w-3.5 text-[var(--dx-text-secondary)] absolute left-3 top-2.5 pointer-events-none" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search actor email, summary, target..."
              className="pl-8"
            />
          </div>
          <Select value={actionType} onChange={(e) => setActionType(e.target.value)}>
            <option value="">All Action Types</option>
            <option value="admin_login_success">Admin Login Success</option>
            <option value="admin_login_failed">Admin Login Failed</option>
            <option value="owner_profile_edited">Owner Profile Edited</option>
            <option value="owner_account_suspended">Account Suspended</option>
            <option value="subscription_created">Subscription Created</option>
            <option value="subscription_extended">Subscription Extended</option>
            <option value="payment_refunded">Payment Refunded</option>
            <option value="notification_sent">Notification Sent</option>
            <option value="coupon_created">Coupon Created</option>
            <option value="admin_permissions_changed">Permissions Changed</option>
          </Select>
        </div>

        {loading ? (
          <LoadingState label="Loading immutable audit logs..." />
        ) : items.length === 0 ? (
          <EmptyState
            title="No audit events found"
            description="All administrative sign-ins, owner modifications, refunds, and notifications are logged automatically."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[var(--dx-border)] text-[11px] text-[var(--dx-text-secondary)] uppercase">
                  <th className="py-2.5 px-3">Timestamp</th>
                  <th className="py-2.5 px-3">Administrator</th>
                  <th className="py-2.5 px-3">Action</th>
                  <th className="py-2.5 px-3">Summary</th>
                  <th className="py-2.5 px-3">IP Address</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--dx-border)]">
                {items.map((log) => (
                  <tr key={log.id} className="hover:bg-[var(--dx-row-hover)]">
                    <td className="py-2.5 px-3 text-[var(--dx-text-secondary)] whitespace-nowrap">
                      {formatDateTime(log.createdAt)}
                    </td>
                    <td className="py-2.5 px-3 text-[var(--dx-text-primary)] font-medium">
                      {log.actorEmail || "System"}
                    </td>
                    <td className="py-2.5 px-3">
                      <StatusBadge status={log.actionType} />
                    </td>
                    <td className="py-2.5 px-3 text-[var(--dx-text-primary)]">{log.summary}</td>
                    <td className="py-2.5 px-3 font-mono text-[11px] text-[var(--dx-text-secondary)]">
                      {log.ipAddress || "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </AdminShell>
  );
}
