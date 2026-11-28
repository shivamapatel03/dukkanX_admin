"use client";

import React from "react";
import { X, AlertCircle, Inbox } from "lucide-react";
import { cn } from "@/lib/utils";

export function Card({
  children,
  className,
  secondary = false,
}: {
  children: React.ReactNode;
  className?: string;
  secondary?: boolean;
}) {
  return (
    <div
      className={cn(
        "rounded-xl border border-[var(--dx-border)] p-4",
        secondary ? "bg-[var(--dx-card-secondary)]" : "bg-[var(--dx-card-primary)]",
        className
      )}
    >
      {children}
    </div>
  );
}

export function StatCard({
  label,
  value,
  sublabel,
  accent = "default",
  icon,
}: {
  label: string;
  value: string | number;
  sublabel?: string;
  accent?: "lime" | "yellow" | "danger" | "default";
  icon?: React.ReactNode;
}) {
  const valueColor =
    accent === "lime"
      ? "text-[var(--dx-lime-text)]"
      : accent === "yellow"
        ? "text-[var(--dx-yellow-text)]"
        : accent === "danger"
          ? "text-[var(--dx-danger-text)]"
          : "text-[var(--dx-text-primary)]";

  return (
    <Card className="p-3.5">
      <div className="flex items-start justify-between gap-2">
        <span className="text-xs font-medium text-[var(--dx-text-secondary)]">{label}</span>
        {icon && <span className="text-[var(--dx-text-secondary)]">{icon}</span>}
      </div>
      <div className={cn("mt-1.5 text-xl font-semibold tracking-tight", valueColor)}>{value}</div>
      {sublabel && <div className="mt-1 text-[11px] text-[var(--dx-text-secondary)]">{sublabel}</div>}
    </Card>
  );
}

export function Button({
  children,
  variant = "primary",
  size = "md",
  className,
  disabled,
  type = "button",
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "outline" | "danger" | "ghost";
  size?: "sm" | "md";
}) {
  const variants = {
    primary:
      "bg-[var(--dx-lime)] text-[var(--dx-on-lime)] hover:bg-[var(--dx-lime-hover)] font-semibold border border-[var(--dx-lime)]",
    secondary:
      "bg-[var(--dx-yellow)] text-[var(--dx-on-yellow)] hover:bg-[var(--dx-yellow-hover)] font-semibold border border-[var(--dx-yellow)]",
    outline:
      "bg-[var(--dx-card-secondary)] text-[var(--dx-text-primary)] hover:bg-[var(--dx-hover)] border border-[var(--dx-border)]",
    danger:
      "bg-[var(--dx-danger-bg)] text-[var(--dx-danger-text)] hover:bg-[var(--dx-danger-hover)] border border-[var(--dx-danger-border)]",
    ghost:
      "bg-transparent text-[var(--dx-text-secondary)] hover:text-[var(--dx-text-primary)] hover:bg-[var(--dx-card-primary)] border border-transparent",
  };

  const sizes = {
    sm: "px-2.5 py-1.5 text-xs rounded-lg",
    md: "px-3.5 py-2 text-sm rounded-lg",
  };

  return (
    <button
      type={type}
      disabled={disabled}
      className={cn(
        "inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap",
        variants[variant],
        sizes[size],
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
}

export function Input({
  className,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={cn(
        "w-full rounded-lg border border-[var(--dx-border)] bg-[var(--dx-card-secondary)] px-3 py-2 text-sm text-[var(--dx-text-primary)] placeholder:text-[var(--dx-text-muted)] focus:border-[var(--dx-lime-text)] focus:outline-none",
        className
      )}
      {...props}
    />
  );
}

export function Select({
  className,
  children,
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={cn(
        "w-full rounded-lg border border-[var(--dx-border)] bg-[var(--dx-card-secondary)] px-3 py-2 text-sm text-[var(--dx-text-primary)] focus:border-[var(--dx-lime-text)] focus:outline-none",
        className
      )}
      {...props}
    >
      {children}
    </select>
  );
}

export function Textarea({
  className,
  ...props
}: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      className={cn(
        "w-full rounded-lg border border-[var(--dx-border)] bg-[var(--dx-card-secondary)] px-3 py-2 text-sm text-[var(--dx-text-primary)] placeholder:text-[var(--dx-text-muted)] focus:border-[var(--dx-lime-text)] focus:outline-none",
        className
      )}
      {...props}
    />
  );
}

export function StatusBadge({ status }: { status: string }) {
  const normalized = status.toLowerCase();
  let styles =
    "bg-[var(--dx-card-secondary)] text-[var(--dx-text-secondary)] border-[var(--dx-border)]";

  if (
    ["active", "successful", "verified", "resolved", "sent", "configured"].includes(normalized)
  ) {
    styles =
      "bg-[var(--dx-success-bg)] text-[var(--dx-success-text)] border-[var(--dx-success-border)]";
  } else if (
    [
      "expiring_soon",
      "free_trial",
      "pending",
      "in_progress",
      "scheduled",
      "warning",
      "trial",
    ].includes(normalized)
  ) {
    styles =
      "bg-[var(--dx-warning-bg)] text-[var(--dx-warning-text)] border-[var(--dx-warning-border)]";
  } else if (
    [
      "expired",
      "suspended",
      "failed",
      "cancelled",
      "deactivated",
      "invalid",
      "revoked",
      "urgent",
      "high",
      "refunded",
    ].includes(normalized)
  ) {
    styles =
      "bg-[var(--dx-danger-bg)] text-[var(--dx-danger-text)] border-[var(--dx-danger-border)]";
  } else if (["open", "medium"].includes(normalized)) {
    styles = "bg-[var(--dx-info-bg)] text-[var(--dx-info-text)] border-[var(--dx-info-border)]";
  }

  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium capitalize",
        styles
      )}
    >
      {status.replace(/_/g, " ")}
    </span>
  );
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  maxWidth = "max-w-lg",
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: "var(--dx-overlay)" }}
    >
      <div
        className={cn(
          "w-full rounded-xl border border-[var(--dx-border)] bg-[var(--dx-card-primary)] p-5 max-h-[90vh] overflow-y-auto",
          maxWidth
        )}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[var(--dx-border)] pb-3">
          <div>
            <h3 className="text-base font-semibold text-[var(--dx-text-primary)]">{title}</h3>
            {subtitle && (
              <p className="mt-0.5 text-xs text-[var(--dx-text-secondary)]">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-[var(--dx-text-secondary)] hover:bg-[var(--dx-card-secondary)] hover:text-[var(--dx-text-primary)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="mt-4">{children}</div>
      </div>
    </div>
  );
}

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h1 className="text-lg font-semibold tracking-tight text-[var(--dx-text-primary)]">
          {title}
        </h1>
        {subtitle && (
          <p className="mt-0.5 text-xs text-[var(--dx-text-secondary)]">{subtitle}</p>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function ErrorBanner({ message }: { message: string }) {
  return (
    <div className="flex items-center gap-2 rounded-lg border border-[var(--dx-danger-border)] bg-[var(--dx-danger-bg)] px-3.5 py-2.5 text-xs text-[var(--dx-danger-text)]">
      <AlertCircle className="h-4 w-4 shrink-0" />
      <span>{message}</span>
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-[var(--dx-border)] bg-[var(--dx-card-secondary)] px-6 py-10 text-center">
      <Inbox className="h-7 w-7 text-[var(--dx-text-secondary)]" />
      <p className="mt-2.5 text-sm font-medium text-[var(--dx-text-primary)]">{title}</p>
      <p className="mt-1 max-w-md text-xs text-[var(--dx-text-secondary)]">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function LoadingState({ label = "Loading data..." }: { label?: string }) {
  return (
    <div className="flex items-center justify-center rounded-xl border border-[var(--dx-border)] bg-[var(--dx-card-secondary)] py-12 text-xs text-[var(--dx-text-secondary)]">
      <div className="h-4 w-4 rounded-full border-2 border-[var(--dx-border)] border-t-[var(--dx-lime-text)] animate-spin mr-2.5" />
      <span>{label}</span>
    </div>
  );
}
