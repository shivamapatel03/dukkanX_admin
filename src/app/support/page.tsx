"use client";

import React, { useEffect, useState, useCallback } from "react";
import { Search, Send } from "lucide-react";
import { AdminShell } from "@/components/layout/AdminShell";
import {
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  Input,
  LoadingState,
  PageHeader,
  Select,
  StatusBadge,
  Textarea,
} from "@/components/ui/primitives";
import { adminFetch, ClientApiError } from "@/lib/admin-client";
import { formatDateTime } from "@/lib/utils";

interface TicketItem {
  id: string;
  ticketNumber: string;
  ownerId: string | null;
  source?: string;
  contactName?: string | null;
  contactPhone?: string | null;
  contactEmail?: string | null;
  deviceInfo?: string | null;
  category?: string;
  ownerCode: string;
  ownerName: string;
  ownerEmail: string;
  shopName: string;
  subject: string;
  message: string;
  status: string;
  priority: string;
  createdAt: string;
}

interface ReplyItem {
  id: string;
  senderType: "owner" | "admin";
  message: string;
  isInternalNote: boolean;
  adminName: string | null;
  createdAt: string;
}

export default function SupportPage() {
  const [tickets, setTickets] = useState<TicketItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [activeTicket, setActiveTicket] = useState<TicketItem | null>(null);
  const [replies, setReplies] = useState<ReplyItem[]>([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [priorityFilter, setPriorityFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [replyText, setReplyText] = useState("");
  const [isInternalNote, setIsInternalNote] = useState(false);

  const loadTickets = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set("search", search.trim());
      if (statusFilter) qs.set("status", statusFilter);
      if (priorityFilter) qs.set("priority", priorityFilter);

      const res = await adminFetch<{ items: TicketItem[] }>(
        `/api/admin/support?${qs.toString()}`
      );
      setTickets(res.items);
      if (!selectedId && res.items[0]) {
        setSelectedId(res.items[0].id);
      }
    } catch (err) {
      setError(err instanceof ClientApiError ? err.message : "Failed to load tickets");
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, priorityFilter, selectedId]);

  const loadThread = useCallback(async (id: string) => {
    try {
      const res = await adminFetch<{ ticket: TicketItem; replies: ReplyItem[] }>(
        `/api/admin/support/${id}`
      );
      setActiveTicket(res.ticket);
      setReplies(res.replies);
    } catch (err) {
      setError(err instanceof ClientApiError ? err.message : "Failed to load ticket thread");
    }
  }, []);

  useEffect(() => {
    loadTickets();
  }, [loadTickets]);

  useEffect(() => {
    if (selectedId) loadThread(selectedId);
  }, [selectedId, loadThread]);

  async function sendReply(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedId || !replyText.trim()) return;
    try {
      await adminFetch(`/api/admin/support/${selectedId}/reply`, {
        method: "POST",
        body: JSON.stringify({
          message: replyText,
          isInternalNote,
        }),
      });
      setReplyText("");
      await loadThread(selectedId);
      await loadTickets();
    } catch (err) {
      setError(err instanceof ClientApiError ? err.message : "Failed to post reply");
    }
  }

  async function updateTicketMeta(field: "status" | "priority", value: string) {
    if (!selectedId) return;
    try {
      await adminFetch(`/api/admin/support/${selectedId}/status`, {
        method: "PATCH",
        body: JSON.stringify({ [field]: value }),
      });
      await loadThread(selectedId);
      await loadTickets();
    } catch (err) {
      setError(err instanceof ClientApiError ? err.message : "Failed to update ticket");
    }
  }

  return (
    <AdminShell>
      <PageHeader
        title="Support Management"
        subtitle="Manage shop owner support requests submitted from the DukaanX Android app"
      />

      {error && <ErrorBanner message={error} />}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <Card className="lg:col-span-5 space-y-3">
          <div className="relative">
            <Search className="h-3.5 w-3.5 text-[var(--dx-text-secondary)] absolute left-3 top-2.5 pointer-events-none" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search ticket #, subject, owner, shop..."
              className="pl-8"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="">All Statuses</option>
              <option value="open">Open</option>
              <option value="in_progress">In Progress</option>
              <option value="resolved">Resolved</option>
              <option value="closed">Closed</option>
            </Select>
            <Select value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value)}>
              <option value="">All Priorities</option>
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
              <option value="urgent">Urgent</option>
            </Select>
          </div>

          {loading ? (
            <LoadingState label="Loading support tickets..." />
          ) : tickets.length === 0 ? (
            <EmptyState
              title="No support tickets"
              description="Owner support tickets submitted from Android will appear here."
            />
          ) : (
            <div className="space-y-2 max-h-[540px] overflow-y-auto">
              {tickets.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSelectedId(t.id)}
                  className={`w-full text-left rounded-lg border p-3 text-xs cursor-pointer transition-colors ${
                    selectedId === t.id
                      ? "border-[var(--dx-lime-text)] bg-[var(--dx-card-secondary)]"
                      : "border-[var(--dx-border)] bg-[var(--dx-card-secondary)] hover:border-[var(--dx-border-hover)]"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="font-mono text-[11px] text-[var(--dx-lime-text)]">
                        {t.ticketNumber}
                      </span>
                      {t.source === "pre_login" && (
                        <span className="rounded bg-[var(--dx-yellow-bg)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--dx-yellow-text)] border border-[var(--dx-warning-border)]">
                          Pre-Login
                        </span>
                      )}
                    </div>
                    <div className="flex gap-1">
                      <StatusBadge status={t.priority} />
                      <StatusBadge status={t.status} />
                    </div>
                  </div>
                  <div className="mt-1 font-semibold text-[var(--dx-text-primary)] truncate">
                    {t.subject}
                  </div>
                  <div className="mt-1 text-[11px] text-[var(--dx-text-secondary)] truncate">
                    {t.ownerName} ({t.shopName}) · {t.ownerEmail}
                  </div>
                </button>
              ))}
            </div>
          )}
        </Card>

        <Card className="lg:col-span-7">
          {!activeTicket ? (
            <EmptyState
              title="Select a ticket"
              description="Choose a support ticket on the left to inspect its thread, update priority, or reply."
            />
          ) : (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b border-[var(--dx-border)] pb-3">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono text-xs text-[var(--dx-lime-text)]">
                      {activeTicket.ticketNumber}
                    </span>
                    {activeTicket.source === "pre_login" && (
                      <span className="rounded bg-[var(--dx-yellow-bg)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--dx-yellow-text)] border border-[var(--dx-warning-border)]">
                        Pre-Login Issue
                      </span>
                    )}
                    <StatusBadge status={activeTicket.status} />
                  </div>
                  <h2 className="mt-1 text-base font-semibold text-[var(--dx-text-primary)]">
                    {activeTicket.subject}
                  </h2>
                  <p className="text-xs text-[var(--dx-text-secondary)]">
                    {activeTicket.ownerName} · {activeTicket.shopName} · {activeTicket.ownerEmail}{" "}
                    · {formatDateTime(activeTicket.createdAt)}
                  </p>
                  {(activeTicket.contactPhone || activeTicket.contactEmail || activeTicket.deviceInfo) && (
                    <p className="mt-1 text-[11px] text-[var(--dx-text-secondary)]">
                      {activeTicket.contactPhone ? `Phone: ${activeTicket.contactPhone}` : ""}
                      {activeTicket.contactPhone && activeTicket.contactEmail ? " · " : ""}
                      {activeTicket.contactEmail ? `Email: ${activeTicket.contactEmail}` : ""}
                      {(activeTicket.contactPhone || activeTicket.contactEmail) && activeTicket.deviceInfo
                        ? " · "
                        : ""}
                      {activeTicket.deviceInfo ? `Device: ${activeTicket.deviceInfo}` : ""}
                    </p>
                  )}
                </div>
                <div className="flex gap-2">
                  <Select
                    value={activeTicket.status}
                    onChange={(e) => updateTicketMeta("status", e.target.value)}
                    className="w-32"
                  >
                    <option value="open">Open</option>
                    <option value="in_progress">In Progress</option>
                    <option value="resolved">Resolved</option>
                    <option value="closed">Closed</option>
                  </Select>
                  <Select
                    value={activeTicket.priority}
                    onChange={(e) => updateTicketMeta("priority", e.target.value)}
                    className="w-28"
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="urgent">Urgent</option>
                  </Select>
                </div>
              </div>

              <div className="rounded-lg border border-[var(--dx-border)] bg-[var(--dx-card-secondary)] p-3 text-xs text-[var(--dx-text-primary)]">
                <div className="text-[10px] uppercase text-[var(--dx-text-secondary)] mb-1">
                  Initial Request
                </div>
                <p className="whitespace-pre-wrap">{activeTicket.message}</p>
              </div>

              <div className="space-y-2 max-h-64 overflow-y-auto">
                {replies.map((r) => (
                  <div
                    key={r.id}
                    className={`rounded-lg border p-3 text-xs ${
                      r.isInternalNote
                        ? "border-[var(--dx-warning-border)] bg-[var(--dx-warning-bg)]"
                        : r.senderType === "admin"
                          ? "border-[var(--dx-success-border)] bg-[var(--dx-success-bg)]"
                          : "border-[var(--dx-border)] bg-[var(--dx-card-secondary)]"
                    }`}
                  >
                    <div className="flex items-center justify-between text-[11px] text-[var(--dx-text-secondary)] mb-1">
                      <span className="font-medium text-[var(--dx-text-primary)]">
                        {r.senderType === "admin"
                          ? `${r.adminName || "Admin"}${r.isInternalNote ? " (Internal Note)" : ""}`
                          : activeTicket.ownerName}
                      </span>
                      <span>{formatDateTime(r.createdAt)}</span>
                    </div>
                    <p className="whitespace-pre-wrap text-[var(--dx-text-primary)]">{r.message}</p>
                  </div>
                ))}
              </div>

              <form onSubmit={sendReply} className="space-y-2 border-t border-[var(--dx-border)] pt-3">
                <Textarea
                  rows={3}
                  required
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder={
                    isInternalNote
                      ? "Write an internal admin note (hidden from shop owner)..."
                      : activeTicket.ownerId
                        ? "Write reply to shop owner (sends push alert)..."
                        : "Save resolution note (pre-login ticket — contact user via phone/email shown above)..."
                  }
                />
                <div className="flex items-center justify-between">
                  <label className="flex items-center gap-2 text-xs text-[var(--dx-yellow-text)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isInternalNote}
                      onChange={(e) => setIsInternalNote(e.target.checked)}
                      className="accent-[#FFE94A]"
                    />
                    <span>Save as internal note only</span>
                  </label>
                  <Button type="submit" size="sm">
                    <Send className="h-3.5 w-3.5" />
                    <span>{isInternalNote ? "Add Internal Note" : "Send Reply"}</span>
                  </Button>
                </div>
              </form>
            </div>
          )}
        </Card>
      </div>
    </AdminShell>
  );
}
