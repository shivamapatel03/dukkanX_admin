"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { Search, Smartphone, Trash2 } from "lucide-react";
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
import { formatDate, formatDateTime } from "@/lib/utils";

interface DeviceItem {
  id: string;
  deviceIdentifier: string;
  ownerId: string;
  ownerCode: string;
  ownerName: string;
  deviceModel: string;
  androidVersion: string;
  appVersion: string;
  isOutdated: boolean;
  registeredAt: string;
  lastActiveAt: string;
  lastSyncAt: string;
  tokenStatus: string;
}

export default function DevicesPage() {
  const [items, setItems] = useState<DeviceItem[]>([]);
  const [latestVersion, setLatestVersion] = useState("1.0.0");
  const [versionBreakdown, setVersionBreakdown] = useState<Record<string, number>>({});
  const [search, setSearch] = useState("");
  const [tokenStatus, setTokenStatus] = useState("");
  const [outdatedOnly, setOutdatedOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDevices = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set("search", search.trim());
      if (tokenStatus) qs.set("tokenStatus", tokenStatus);
      if (outdatedOnly) qs.set("outdated", "true");

      const res = await adminFetch<{
        latestAppVersion: string;
        versionBreakdown: Record<string, number>;
        items: DeviceItem[];
      }>(`/api/admin/devices?${qs.toString()}`);

      setItems(res.items);
      setLatestVersion(res.latestAppVersion);
      setVersionBreakdown(res.versionBreakdown);
    } catch (err) {
      setError(err instanceof ClientApiError ? err.message : "Failed to load devices");
    } finally {
      setLoading(false);
    }
  }, [search, tokenStatus, outdatedOnly]);

  useEffect(() => {
    loadDevices();
  }, [loadDevices]);

  async function removeDevice(dev: DeviceItem) {
    if (
      !window.confirm(
        `Remove obsolete device registration ${dev.deviceModel} (${dev.deviceIdentifier})?`
      )
    ) {
      return;
    }
    try {
      await adminFetch(`/api/admin/devices/${dev.id}`, { method: "DELETE" });
      await loadDevices();
    } catch (err) {
      setError(err instanceof ClientApiError ? err.message : "Failed to remove device");
    }
  }

  return (
    <AdminShell>
      <PageHeader
        title="Device Management"
        subtitle={`Track registered Android installations, app versions (latest: v${latestVersion}), and FCM token health`}
      />

      {error && <ErrorBanner message={error} />}

      {Object.keys(versionBreakdown).length > 0 && (
        <div className="flex flex-wrap gap-2">
          {Object.entries(versionBreakdown).map(([ver, count]) => (
            <div
              key={ver}
              className="flex items-center gap-2 rounded-lg border border-[var(--dx-border)] bg-[var(--dx-card-secondary)] px-3 py-1.5 text-xs"
            >
              <Smartphone className="h-3.5 w-3.5 text-[var(--dx-lime-text)]" />
              <span className="font-mono text-[var(--dx-text-primary)]">v{ver}</span>
              <span className="text-[var(--dx-text-secondary)]">{count} device(s)</span>
            </div>
          ))}
        </div>
      )}

      <Card>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 mb-4">
          <div className="relative">
            <Search className="h-3.5 w-3.5 text-[var(--dx-text-secondary)] absolute left-3 top-2.5 pointer-events-none" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search model, device ID, owner, version..."
              className="pl-8"
            />
          </div>
          <Select value={tokenStatus} onChange={(e) => setTokenStatus(e.target.value)}>
            <option value="">All FCM Token Statuses</option>
            <option value="active">Active</option>
            <option value="invalid">Invalid</option>
            <option value="revoked">Revoked</option>
            <option value="none">No Token</option>
          </Select>
          <label className="flex items-center gap-2 rounded-lg border border-[var(--dx-border)] bg-[var(--dx-card-secondary)] px-3 py-2 text-xs text-[var(--dx-text-primary)] cursor-pointer">
            <input
              type="checkbox"
              checked={outdatedOnly}
              onChange={(e) => setOutdatedOnly(e.target.checked)}
              className="accent-[#FFE94A]"
            />
            <span>Show outdated app versions only</span>
          </label>
        </div>

        {loading ? (
          <LoadingState label="Loading registered Android devices..." />
        ) : items.length === 0 ? (
          <EmptyState
            title="No registered devices"
            description="Devices register automatically when shop owners authenticate in the DukaanX Android app."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[var(--dx-border)] text-[11px] text-[var(--dx-text-secondary)] uppercase">
                  <th className="py-2.5 px-3">Device ID</th>
                  <th className="py-2.5 px-3">Owner</th>
                  <th className="py-2.5 px-3">Model / Android</th>
                  <th className="py-2.5 px-3">App Version</th>
                  <th className="py-2.5 px-3">Registered</th>
                  <th className="py-2.5 px-3">Last Sync</th>
                  <th className="py-2.5 px-3">FCM Token</th>
                  <th className="py-2.5 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--dx-border)]">
                {items.map((d) => (
                  <tr key={d.id} className="hover:bg-[var(--dx-row-hover)]">
                    <td className="py-2.5 px-3 font-mono text-[11px] text-[var(--dx-text-secondary)]">
                      {d.deviceIdentifier.slice(0, 14)}...
                    </td>
                    <td className="py-2.5 px-3">
                      <Link
                        href={`/owners/${d.ownerId}`}
                        className="font-medium text-[var(--dx-text-primary)] hover:text-[var(--dx-lime-text)]"
                      >
                        {d.ownerName}
                      </Link>
                      <div className="text-[10px] font-mono text-[var(--dx-text-secondary)]">
                        {d.ownerCode}
                      </div>
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="text-[var(--dx-text-primary)]">{d.deviceModel}</div>
                      <div className="text-[11px] text-[var(--dx-text-secondary)]">
                        Android {d.androidVersion}
                      </div>
                    </td>
                    <td className="py-2.5 px-3">
                      <span className="font-mono text-[var(--dx-text-primary)]">v{d.appVersion}</span>
                      {d.isOutdated && (
                        <span className="ml-1.5 rounded bg-[var(--dx-warning-bg)] border border-[var(--dx-warning-border)] px-1.5 py-0.5 text-[10px] text-[var(--dx-warning-text)]">
                          Outdated
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-[var(--dx-text-secondary)]">
                      {formatDate(d.registeredAt)}
                    </td>
                    <td className="py-2.5 px-3 text-[var(--dx-text-secondary)]">
                      {formatDateTime(d.lastSyncAt)}
                    </td>
                    <td className="py-2.5 px-3">
                      <StatusBadge status={d.tokenStatus} />
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => removeDevice(d)}
                        className="rounded p-1.5 text-[var(--dx-text-secondary)] hover:bg-[var(--dx-danger-bg)] hover:text-[var(--dx-danger-text)] cursor-pointer"
                        title="Remove obsolete device"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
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
