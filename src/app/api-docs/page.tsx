"use client";

import React, { useEffect, useState } from "react";
import { Download } from "lucide-react";
import { AdminShell } from "@/components/layout/AdminShell";
import { Button, Card, LoadingState, PageHeader } from "@/components/ui/primitives";

interface OpenApiSpec {
  info: { title: string; version: string; description: string };
  paths: Record<
    string,
    Record<string, { tags?: string[]; summary?: string; security?: unknown[] }>
  >;
}

export default function ApiDocsPage() {
  const [spec, setSpec] = useState<OpenApiSpec | null>(null);
  const [filter, setFilter] = useState<"all" | "android" | "admin">("all");

  useEffect(() => {
    fetch("/api/docs")
      .then((r) => r.json())
      .then((data) => setSpec(data as OpenApiSpec));
  }, []);

  const entries = spec
    ? Object.entries(spec.paths).filter(([path]) => {
        if (filter === "android") return path.startsWith("/api/v1/");
        if (filter === "admin") return path.startsWith("/api/admin/");
        return true;
      })
    : [];

  return (
    <AdminShell>
      <PageHeader
        title="OpenAPI 3.1 Reference"
        subtitle="REST API contract for DukaanX Android App (/api/v1/*) and Super Admin Console (/api/admin/*)"
        actions={
          <>
            <Button
              size="sm"
              variant={filter === "all" ? "primary" : "outline"}
              onClick={() => setFilter("all")}
            >
              All
            </Button>
            <Button
              size="sm"
              variant={filter === "android" ? "primary" : "outline"}
              onClick={() => setFilter("android")}
            >
              Android /api/v1/*
            </Button>
            <Button
              size="sm"
              variant={filter === "admin" ? "primary" : "outline"}
              onClick={() => setFilter("admin")}
            >
              Admin /api/admin/*
            </Button>
            <a href="/api/docs" target="_blank" rel="noreferrer">
              <Button size="sm" variant="outline">
                <Download className="h-3.5 w-3.5" /> OpenAPI JSON
              </Button>
            </a>
          </>
        }
      />

      {!spec ? (
        <LoadingState label="Loading OpenAPI specification..." />
      ) : (
        <div className="space-y-2.5">
          <Card secondary className="text-xs text-[var(--dx-text-secondary)]">
            <strong className="text-[var(--dx-text-primary)]">{spec.info.title}</strong> (v
            {spec.info.version}) — {spec.info.description}
          </Card>
          {entries.map(([path, methods]) => (
            <Card key={path} className="p-3">
              <div className="font-mono text-xs font-semibold text-[var(--dx-lime-text)]">
                {path}
              </div>
              <div className="mt-2 space-y-1.5">
                {Object.entries(methods).map(([method, op]) => (
                  <div
                    key={method}
                    className="flex flex-wrap items-center justify-between gap-2 rounded border border-[var(--dx-border)] bg-[var(--dx-card-secondary)] px-3 py-1.5 text-xs"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="rounded bg-[var(--dx-card-primary)] border border-[var(--dx-border)] px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-[var(--dx-yellow-text)]">
                        {method}
                      </span>
                      <span className="text-[var(--dx-text-primary)]">{op.summary}</span>
                    </div>
                    <span className="text-[11px] text-[var(--dx-text-secondary)]">
                      {op.tags?.join(", ") || "Platform"}
                    </span>
                  </div>
                ))}
              </div>
            </Card>
          ))}
        </div>
      )}
    </AdminShell>
  );
}
