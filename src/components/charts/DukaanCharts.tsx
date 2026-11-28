"use client";

import React from "react";

export interface ChartDatum {
  label: string;
  value: number;
  secondaryValue?: number;
}

export function CompactBarChart({
  data,
  color = "var(--dx-chart-lime)",
  secondaryColor = "var(--dx-chart-yellow)",
  formatValue = (v) => String(v),
  emptyLabel = "No records in range",
}: {
  data: ChartDatum[];
  color?: string;
  secondaryColor?: string;
  formatValue?: (v: number) => string;
  emptyLabel?: string;
}) {
  if (!data || data.length === 0) {
    return (
      <div className="flex h-40 items-center justify-center rounded-lg border border-[var(--dx-border)] bg-[var(--dx-card-secondary)] text-xs text-[var(--dx-text-secondary)]">
        {emptyLabel}
      </div>
    );
  }

  const max = Math.max(
    1,
    ...data.map((d) => Math.max(d.value, d.secondaryValue ?? 0))
  );

  return (
    <div className="rounded-lg border border-[var(--dx-border)] bg-[var(--dx-card-secondary)] p-3">
      <div className="flex h-36 items-end gap-2">
        {data.map((d, idx) => {
          const primaryPct = Math.max(4, Math.round((d.value / max) * 100));
          const hasSecondary = d.secondaryValue !== undefined;
          const secondaryPct = hasSecondary
            ? Math.max(4, Math.round(((d.secondaryValue ?? 0) / max) * 100))
            : 0;

          return (
            <div
              key={`${d.label}-${idx}`}
              className="group relative flex flex-1 flex-col items-center justify-end h-full"
            >
              <div className="pointer-events-none absolute -top-2 z-10 hidden rounded bg-[var(--dx-card-primary)] border border-[var(--dx-border)] px-2 py-0.5 text-[10px] text-[var(--dx-text-primary)] group-hover:block whitespace-nowrap">
                {d.label}: {formatValue(d.value)}
                {hasSecondary ? ` / ${formatValue(d.secondaryValue ?? 0)}` : ""}
              </div>
              <div className="flex w-full items-end justify-center gap-1 h-28">
                <div
                  className="w-full max-w-[20px] rounded-t"
                  style={{ height: `${primaryPct}%`, backgroundColor: color }}
                />
                {hasSecondary && (
                  <div
                    className="w-full max-w-[14px] rounded-t"
                    style={{ height: `${secondaryPct}%`, backgroundColor: secondaryColor }}
                  />
                )}
              </div>
              <span className="mt-1.5 truncate max-w-full text-[10px] text-[var(--dx-text-secondary)]">
                {d.label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function SegmentedComparisonBar({
  segments,
}: {
  segments: { label: string; value: number; color: string }[];
}) {
  const total = segments.reduce((sum, s) => sum + s.value, 0);

  return (
    <div className="rounded-lg border border-[var(--dx-border)] bg-[var(--dx-card-secondary)] p-3">
      <div className="flex h-3 w-full overflow-hidden rounded-full bg-[var(--dx-card-primary)] border border-[var(--dx-border)]">
        {total === 0 ? (
          <div className="h-full w-full bg-[var(--dx-card-primary)]" />
        ) : (
          segments.map((seg) => {
            const pct = (seg.value / total) * 100;
            if (pct <= 0) return null;
            return (
              <div
                key={seg.label}
                style={{ width: `${pct}%`, backgroundColor: seg.color }}
                className="h-full"
                title={`${seg.label}: ${seg.value}`}
              />
            );
          })
        )}
      </div>
      <div className="mt-3 grid grid-cols-2 sm:grid-cols-3 gap-2">
        {segments.map((seg) => {
          const pct = total > 0 ? Math.round((seg.value / total) * 100) : 0;
          return (
            <div
              key={seg.label}
              className="flex items-center justify-between rounded-md bg-[var(--dx-card-primary)] border border-[var(--dx-border)] px-2.5 py-1.5"
            >
              <div className="flex items-center gap-1.5">
                <span
                  className="h-2 w-2 rounded-full shrink-0"
                  style={{ backgroundColor: seg.color }}
                />
                <span className="text-[11px] text-[var(--dx-text-secondary)] truncate">
                  {seg.label}
                </span>
              </div>
              <span className="text-xs font-semibold text-[var(--dx-text-primary)]">
                {seg.value}{" "}
                <span className="text-[10px] text-[var(--dx-text-secondary)]">({pct}%)</span>
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
