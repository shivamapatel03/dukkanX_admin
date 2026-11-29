"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Code2,
  Edit3,
  ExternalLink,
  Eye,
  Image as ImageIcon,
  MousePointerClick,
  Plus,
  Power,
  Smartphone,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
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
  StatCard,
  StatusBadge,
  Textarea,
} from "@/components/ui/primitives";
import { adminFetch, ClientApiError } from "@/lib/admin-client";
import {
  BANNER_PRESETS,
  compressBannerImageFile,
  generatePresetBannerDataUrl,
  type BannerPresetKey,
} from "@/lib/banner-artwork";
import { formatDate } from "@/lib/utils";

interface BannerItem {
  id: string;
  title: string;
  subtitle: string;
  badgeText: string;
  imageUrl: string;
  androidImageUrl: string;
  isUploadedImage: boolean;
  ctaText: string;
  actionType: "screen" | "external_url" | "coupon" | "none";
  targetScreen: "dashboard" | "subscription" | "payment_history" | "feature_info" | "support" | "profile";
  actionUrl: string | null;
  couponCode: string | null;
  placement: "home_dashboard" | "subscription_screen" | "all";
  targetAudience:
    | "all_owners"
    | "free_trial"
    | "active_subscribers"
    | "expired_subscribers"
    | "monthly_users"
    | "yearly_users";
  accentColor: "#A3F45B" | "#FFE94A" | "#8CC8FF" | "#FF7B7B";
  sortOrder: number;
  startDate: string;
  expiryDate: string | null;
  isActive: boolean;
  effectiveStatus: "active" | "scheduled" | "expired" | "paused";
  impressionCount: number;
  clickCount: number;
  createdAt: string;
}

interface CouponOption {
  id: string;
  code: string;
  title: string;
  isActive: boolean;
}

const ACCENT_OPTIONS: { value: BannerItem["accentColor"]; label: string }[] = [
  { value: "#A3F45B", label: "Neon Lime" },
  { value: "#FFE94A", label: "Bright Yellow" },
  { value: "#8CC8FF", label: "Sky Blue" },
  { value: "#FF7B7B", label: "Alert Coral" },
];

export default function BannersPage() {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [items, setItems] = useState<BannerItem[]>([]);
  const [coupons, setCoupons] = useState<CouponOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [apiPreviewOpen, setApiPreviewOpen] = useState(false);
  const [apiPayload, setApiPayload] = useState<string>("");

  // Form state (supports both Create & Edit)
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [subtitle, setSubtitle] = useState("");
  const [badgeText, setBadgeText] = useState("LIMITED OFFER");
  const [imageUrl, setImageUrl] = useState("");
  const [ctaText, setCtaText] = useState("Explore");
  const [actionType, setActionType] = useState<BannerItem["actionType"]>("screen");
  const [targetScreen, setTargetScreen] = useState<BannerItem["targetScreen"]>("subscription");
  const [actionUrl, setActionUrl] = useState("");
  const [couponCode, setCouponCode] = useState("");
  const [placement, setPlacement] = useState<BannerItem["placement"]>("home_dashboard");
  const [targetAudience, setTargetAudience] = useState<BannerItem["targetAudience"]>("all_owners");
  const [accentColor, setAccentColor] = useState<BannerItem["accentColor"]>("#A3F45B");
  const [sortOrder, setSortOrder] = useState("1");
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [expiryDate, setExpiryDate] = useState("");
  const [isActive, setIsActive] = useState(true);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [bannersRes, couponsRes] = await Promise.all([
        adminFetch<{ items: BannerItem[] }>("/api/admin/banners"),
        adminFetch<{ items: CouponOption[] }>("/api/admin/coupons").catch(() => ({ items: [] })),
      ]);
      setItems(bannersRes.items);
      setCoupons(couponsRes.items.filter((c) => c.isActive));
    } catch (err) {
      setError(err instanceof ClientApiError ? err.message : "Failed to load promotional banners");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  function resetForm(nextOrder?: number) {
    setEditingId(null);
    setTitle("");
    setSubtitle("");
    setBadgeText("LIMITED OFFER");
    setImageUrl("");
    setCtaText("Explore");
    setActionType("screen");
    setTargetScreen("subscription");
    setActionUrl("");
    setCouponCode("");
    setPlacement("home_dashboard");
    setTargetAudience("all_owners");
    setAccentColor("#A3F45B");
    setSortOrder(String(nextOrder ?? items.length + 1));
    setStartDate(new Date().toISOString().slice(0, 10));
    setExpiryDate("");
    setIsActive(true);
  }

  function loadIntoEditor(b: BannerItem) {
    setEditingId(b.id);
    setTitle(b.title);
    setSubtitle(b.subtitle);
    setBadgeText(b.badgeText);
    setImageUrl(b.imageUrl);
    setCtaText(b.ctaText);
    setActionType(b.actionType);
    setTargetScreen(b.targetScreen);
    setActionUrl(b.actionUrl || "");
    setCouponCode(b.couponCode || "");
    setPlacement(b.placement);
    setTargetAudience(b.targetAudience);
    setAccentColor(b.accentColor);
    setSortOrder(String(b.sortOrder));
    setStartDate(b.startDate.slice(0, 10));
    setExpiryDate(b.expiryDate ? b.expiryDate.slice(0, 10) : "");
    setIsActive(b.isActive);
    setError(null);
    setSuccessMsg(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    try {
      const compressed = await compressBannerImageFile(file);
      setImageUrl(compressed);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to process image file");
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  function applyPreset(key: BannerPresetKey) {
    const preset = BANNER_PRESETS.find((p) => p.key === key);
    if (!preset) return;
    const artwork = generatePresetBannerDataUrl(key);
    setTitle(preset.title);
    setSubtitle(preset.subtitle);
    setBadgeText(preset.badgeText);
    setCtaText(preset.ctaText);
    setAccentColor(preset.accentColor);
    setTargetScreen(preset.targetScreen);
    setActionType("screen");
    if (artwork) setImageUrl(artwork);
    setError(null);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    if (!imageUrl.trim()) {
      setError("Upload a banner image, choose a starter artwork, or paste an image URL first.");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        title: title.trim(),
        subtitle: subtitle.trim(),
        badgeText: badgeText.trim(),
        imageUrl: imageUrl.trim(),
        ctaText: ctaText.trim() || "Explore",
        actionType,
        targetScreen,
        actionUrl: actionType === "external_url" && actionUrl.trim() ? actionUrl.trim() : null,
        couponCode: actionType === "coupon" && couponCode.trim() ? couponCode.trim() : null,
        placement,
        targetAudience,
        accentColor,
        sortOrder: Math.max(1, Number(sortOrder) || 1),
        startDate: new Date(`${startDate}T00:00:00.000Z`).toISOString(),
        expiryDate: expiryDate ? new Date(`${expiryDate}T23:59:59.000Z`).toISOString() : null,
        isActive,
      };

      if (editingId) {
        await adminFetch(`/api/admin/banners/${editingId}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        setSuccessMsg("Promotional banner updated and synced to the Android app.");
      } else {
        await adminFetch("/api/admin/banners", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        setSuccessMsg("Promotional banner created and ready for the Android dashboard.");
      }

      const nextCount = editingId ? items.length + 1 : items.length + 2;
      resetForm(nextCount);
      await loadData();
    } catch (err) {
      setError(err instanceof ClientApiError ? err.message : "Failed to save promotional banner");
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(b: BannerItem) {
    setError(null);
    try {
      await adminFetch(`/api/admin/banners/${b.id}`, {
        method: "PATCH",
        body: JSON.stringify({ isActive: !b.isActive }),
      });
      await loadData();
    } catch (err) {
      setError(err instanceof ClientApiError ? err.message : "Failed to toggle banner status");
    }
  }

  async function nudgeOrder(b: BannerItem, delta: -1 | 1) {
    const nextOrder = Math.max(1, b.sortOrder + delta);
    try {
      await adminFetch(`/api/admin/banners/${b.id}`, {
        method: "PATCH",
        body: JSON.stringify({ sortOrder: nextOrder }),
      });
      await loadData();
    } catch (err) {
      setError(err instanceof ClientApiError ? err.message : "Failed to reorder banner");
    }
  }

  async function deleteBanner(b: BannerItem) {
    if (!window.confirm(`Delete promotional banner "${b.title}"? It will stop showing in the app immediately.`)) {
      return;
    }
    try {
      await adminFetch(`/api/admin/banners/${b.id}`, { method: "DELETE" });
      if (editingId === b.id) resetForm();
      await loadData();
    } catch (err) {
      setError(err instanceof ClientApiError ? err.message : "Failed to delete banner");
    }
  }

  async function openAndroidFeedPreview() {
    try {
      const res = await fetch("/api/v1/banners?placement=home_dashboard");
      const json = await res.json();
      setApiPayload(JSON.stringify(json, null, 2));
      setApiPreviewOpen(true);
    } catch {
      setError("Failed to preview Android banner feed");
    }
  }

  const liveCount = items.filter((b) => b.effectiveStatus === "active").length;
  const totalImpressions = items.reduce((acc, b) => acc + b.impressionCount, 0);
  const totalClicks = items.reduce((acc, b) => acc + b.clickCount, 0);
  const ctr = totalImpressions > 0 ? ((totalClicks / totalImpressions) * 100).toFixed(1) : "0.0";

  const filteredItems = items.filter((b) => {
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      b.title.toLowerCase().includes(q) ||
      b.subtitle.toLowerCase().includes(q) ||
      b.badgeText.toLowerCase().includes(q) ||
      (b.couponCode || "").toLowerCase().includes(q);
    const matchesStatus = !statusFilter || b.effectiveStatus === statusFilter;
    return matchesSearch && matchesStatus;
  });

  return (
    <AdminShell>
      <PageHeader
        title="Dashboard Promotional Banners"
        subtitle="Design, upload images, target shop owner segments, and publish live promotional banners to the DukaanX Android dashboard"
        actions={
          <>
            <Button variant="outline" size="sm" onClick={openAndroidFeedPreview}>
              <Code2 className="h-3.5 w-3.5" />
              <span>App Feed JSON</span>
            </Button>
            {editingId && (
              <Button variant="secondary" size="sm" onClick={() => resetForm()}>
                <Plus className="h-3.5 w-3.5" />
                <span>New Banner</span>
              </Button>
            )}
          </>
        }
      />

      {error && <ErrorBanner message={error} />}
      {successMsg && (
        <div className="rounded-lg border border-[var(--dx-success-border)] bg-[var(--dx-success-bg)] px-3.5 py-2.5 text-xs text-[var(--dx-success-text)]">
          {successMsg}
        </div>
      )}

      {/* KPI Row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <StatCard
          label="Total Banners"
          value={items.length}
          icon={<ImageIcon className="h-4 w-4" />}
          sublabel="Uploaded to Neon"
        />
        <StatCard
          label="Live on App Now"
          value={liveCount}
          accent="lime"
          icon={<Smartphone className="h-4 w-4 text-[var(--dx-lime-text)]" />}
          sublabel="Visible in Android app"
        />
        <StatCard
          label="App Impressions"
          value={totalImpressions}
          accent="yellow"
          icon={<Eye className="h-4 w-4 text-[var(--dx-yellow-text)]" />}
          sublabel="Dashboard views reported"
        />
        <StatCard
          label="Banner Clicks"
          value={totalClicks}
          accent="lime"
          icon={<MousePointerClick className="h-4 w-4 text-[var(--dx-lime-text)]" />}
          sublabel={`${ctr}% avg CTR`}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left: Promotional Banner Studio + Live Android Dashboard Mockup */}
        <Card className="lg:col-span-5 space-y-4">
          <div className="flex items-center justify-between border-b border-[var(--dx-border)] pb-3">
            <div>
              <h2 className="text-sm font-semibold text-[var(--dx-text-primary)] flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-[var(--dx-lime-text)]" />
                {editingId ? "Edit Promotional Banner" : "Create Dashboard Banner"}
              </h2>
              <p className="text-[11px] text-[var(--dx-text-secondary)]">
                Upload artwork or paste an image URL — serves natively to Android
              </p>
            </div>
            {editingId && (
              <button
                type="button"
                onClick={() => resetForm()}
                className="text-xs text-[var(--dx-text-secondary)] hover:text-[var(--dx-text-primary)] cursor-pointer"
              >
                Cancel edit
              </button>
            )}
          </div>

          {/* Live Android App Home Dashboard Preview */}
          <div className="rounded-xl border border-[var(--dx-border)] bg-[var(--dx-bg-primary)] p-3 space-y-2">
            <div className="flex items-center justify-between text-[10px] uppercase tracking-wider text-[var(--dx-text-secondary)]">
              <span className="flex items-center gap-1.5">
                <Smartphone className="h-3 w-3 text-[var(--dx-lime-text)]" />
                Live Android App Preview ({placement.replace(/_/g, " ")})
              </span>
              <span className="font-mono text-[var(--dx-text-muted)]">#{sortOrder || "1"}</span>
            </div>

            <div
              className="overflow-hidden rounded-xl border bg-[var(--dx-card-primary)]"
              style={{ borderColor: accentColor }}
            >
              <div className="relative aspect-[16/7] w-full bg-[var(--dx-card-secondary)] flex items-center justify-center overflow-hidden">
                {imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={imageUrl}
                    alt={title || "Banner preview"}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="text-center px-4 py-6">
                    <ImageIcon className="h-7 w-7 mx-auto text-[var(--dx-text-muted)]" />
                    <p className="mt-1.5 text-[11px] text-[var(--dx-text-secondary)]">
                      Upload a 16:7 banner image or pick a starter graphic below
                    </p>
                  </div>
                )}
                {badgeText.trim() && (
                  <span
                    className="absolute top-2 left-2 rounded px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide"
                    style={{ backgroundColor: accentColor, color: "#050900" }}
                  >
                    {badgeText.trim()}
                  </span>
                )}
              </div>

              <div className="p-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="truncate text-xs font-semibold text-[var(--dx-text-primary)]">
                    {title.trim() || "Promotional Banner Headline"}
                  </div>
                  <div className="truncate text-[11px] text-[var(--dx-text-secondary)]">
                    {subtitle.trim() || "Short promotional message shown on the shop dashboard"}
                  </div>
                </div>
                {actionType !== "none" && (
                  <span
                    className="shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-semibold"
                    style={{ backgroundColor: accentColor, color: "#050900" }}
                  >
                    {ctaText.trim() || "Explore"}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* 1-Click Starter Artwork Generator */}
          <div>
            <div className="text-[11px] font-medium text-[var(--dx-text-secondary)] mb-1.5">
              Quick DukaanX Starter Artwork (Auto-generates banner image)
            </div>
            <div className="flex flex-wrap gap-1.5">
              {BANNER_PRESETS.map((preset) => (
                <button
                  key={preset.key}
                  type="button"
                  onClick={() => applyPreset(preset.key)}
                  className="rounded-lg border border-[var(--dx-border)] bg-[var(--dx-card-secondary)] px-2.5 py-1 text-[11px] text-[var(--dx-text-primary)] hover:border-[var(--dx-lime-text)] cursor-pointer transition-colors"
                >
                  + {preset.label}
                </button>
              ))}
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3">
            {/* Image Upload + URL */}
            <div className="rounded-lg border border-[var(--dx-border)] bg-[var(--dx-card-secondary)] p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-medium text-[var(--dx-text-primary)]">
                  Banner Image (Recommended 1200x480 / 16:7)
                </label>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  onChange={handleFileSelect}
                  className="hidden"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>Upload Image</span>
                </Button>
              </div>
              <Input
                value={imageUrl.startsWith("data:") ? "" : imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                placeholder={
                  imageUrl.startsWith("data:")
                    ? "Uploaded image ready (or paste an https:// URL to replace)"
                    : "Or paste https://... banner image URL"
                }
              />
              {imageUrl.startsWith("data:") && (
                <div className="flex items-center justify-between text-[11px] text-[var(--dx-lime-text)]">
                  <span>Custom image uploaded & compressed for fast Android loading</span>
                  <button
                    type="button"
                    onClick={() => setImageUrl("")}
                    className="text-[var(--dx-danger-text)] hover:underline cursor-pointer"
                  >
                    Clear
                  </button>
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs text-[var(--dx-text-secondary)] mb-1">
                Banner Headline
              </label>
              <Input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Diwali Offer: Save 20% on Yearly Plan"
              />
            </div>

            <div>
              <label className="block text-xs text-[var(--dx-text-secondary)] mb-1">
                Subtitle / Description
              </label>
              <Textarea
                rows={2}
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                placeholder="Renew before expiry to keep automated reminders active..."
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs text-[var(--dx-text-secondary)] mb-1">
                  Badge Tag (Optional)
                </label>
                <Input
                  value={badgeText}
                  onChange={(e) => setBadgeText(e.target.value)}
                  placeholder="LIMITED OFFER"
                />
              </div>
              <div>
                <label className="block text-xs text-[var(--dx-text-secondary)] mb-1">
                  Button CTA Label
                </label>
                <Input
                  value={ctaText}
                  onChange={(e) => setCtaText(e.target.value)}
                  placeholder="Upgrade Now"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs text-[var(--dx-text-secondary)] mb-1">
                  App Placement
                </label>
                <Select
                  value={placement}
                  onChange={(e) => setPlacement(e.target.value as BannerItem["placement"])}
                >
                  <option value="home_dashboard">Home Dashboard</option>
                  <option value="subscription_screen">Subscription Screen</option>
                  <option value="all">Both Dashboard &amp; Plans</option>
                </Select>
              </div>
              <div>
                <label className="block text-xs text-[var(--dx-text-secondary)] mb-1">
                  Target Audience
                </label>
                <Select
                  value={targetAudience}
                  onChange={(e) =>
                    setTargetAudience(e.target.value as BannerItem["targetAudience"])
                  }
                >
                  <option value="all_owners">All Registered Owners</option>
                  <option value="free_trial">Free Trial Owners</option>
                  <option value="active_subscribers">Active Subscribers</option>
                  <option value="expired_subscribers">Expired / Renewal Due</option>
                  <option value="monthly_users">Monthly Plan Users</option>
                  <option value="yearly_users">Yearly Plan Users</option>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs text-[var(--dx-text-secondary)] mb-1">
                  When Owner Taps Banner
                </label>
                <Select
                  value={actionType}
                  onChange={(e) => setActionType(e.target.value as BannerItem["actionType"])}
                >
                  <option value="screen">Open Android Screen</option>
                  <option value="coupon">Open Plans + Coupon Code</option>
                  <option value="external_url">Open Web URL</option>
                  <option value="none">Display Only (No Action)</option>
                </Select>
              </div>

              {actionType === "screen" && (
                <div>
                  <label className="block text-xs text-[var(--dx-text-secondary)] mb-1">
                    Destination Screen
                  </label>
                  <Select
                    value={targetScreen}
                    onChange={(e) =>
                      setTargetScreen(e.target.value as BannerItem["targetScreen"])
                    }
                  >
                    <option value="subscription">Subscription Plans</option>
                    <option value="dashboard">Dashboard Home</option>
                    <option value="payment_history">Payment History</option>
                    <option value="feature_info">Feature Showcase</option>
                    <option value="support">Support Helpdesk</option>
                    <option value="profile">Owner Profile</option>
                  </Select>
                </div>
              )}

              {actionType === "coupon" && (
                <div>
                  <label className="block text-xs text-[var(--dx-text-secondary)] mb-1">
                    Coupon Code
                  </label>
                  {coupons.length > 0 ? (
                    <Select value={couponCode} onChange={(e) => setCouponCode(e.target.value)}>
                      <option value="">Select active coupon...</option>
                      {coupons.map((c) => (
                        <option key={c.id} value={c.code}>
                          {c.code} — {c.title}
                        </option>
                      ))}
                    </Select>
                  ) : (
                    <Input
                      value={couponCode}
                      onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                      placeholder="DIWALI20"
                    />
                  )}
                </div>
              )}

              {actionType === "external_url" && (
                <div>
                  <label className="block text-xs text-[var(--dx-text-secondary)] mb-1">
                    External Link URL
                  </label>
                  <Input
                    type="url"
                    required
                    value={actionUrl}
                    onChange={(e) => setActionUrl(e.target.value)}
                    placeholder="https://..."
                  />
                </div>
              )}
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="block text-xs text-[var(--dx-text-secondary)] mb-1">
                  Display Order
                </label>
                <Input
                  type="number"
                  min={1}
                  max={999}
                  value={sortOrder}
                  onChange={(e) => setSortOrder(e.target.value)}
                />
              </div>
              <div>
                <label className="block text-xs text-[var(--dx-text-secondary)] mb-1">
                  Start Date
                </label>
                <Input
                  type="date"
                  required
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                />
              </div>
              <div>
                <label className="block text-xs text-[var(--dx-text-secondary)] mb-1">
                  Expiry (Optional)
                </label>
                <Input
                  type="date"
                  value={expiryDate}
                  onChange={(e) => setExpiryDate(e.target.value)}
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex items-center gap-2">
                <span className="text-xs text-[var(--dx-text-secondary)]">Accent:</span>
                {ACCENT_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    title={opt.label}
                    onClick={() => setAccentColor(opt.value)}
                    className={`h-5 w-5 rounded-full border cursor-pointer ${
                      accentColor === opt.value
                        ? "ring-2 ring-[var(--dx-text-primary)] border-[#050900]"
                        : "border-[var(--dx-border)]"
                    }`}
                    style={{ backgroundColor: opt.value }}
                  />
                ))}
              </div>

              <label className="flex items-center gap-2 text-xs text-[var(--dx-text-primary)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="accent-[#A3F45B]"
                />
                <span>Publish Active</span>
              </label>
            </div>

            <Button type="submit" className="w-full" disabled={saving}>
              {saving
                ? "Saving Banner..."
                : editingId
                  ? "Save Banner Changes"
                  : "Publish Promotional Banner"}
            </Button>
          </form>
        </Card>

        {/* Right: Published Dashboard Banners Manager */}
        <Card className="lg:col-span-7 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div>
              <h2 className="text-sm font-semibold text-[var(--dx-text-primary)]">
                App Banner Carousel &amp; Analytics
              </h2>
              <p className="text-[11px] text-[var(--dx-text-secondary)]">
                Android endpoint: <code className="font-mono text-[var(--dx-lime-text)]">GET /api/v1/banners</code>
              </p>
            </div>
            <div className="flex gap-2">
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search banners..."
                className="w-40 sm:w-48"
              />
              <Select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="w-32"
              >
                <option value="">All Status</option>
                <option value="active">Live</option>
                <option value="scheduled">Scheduled</option>
                <option value="paused">Paused</option>
                <option value="expired">Expired</option>
              </Select>
            </div>
          </div>

          {loading ? (
            <LoadingState label="Loading promotional banners..." />
          ) : filteredItems.length === 0 ? (
            <EmptyState
              title="No promotional banners yet"
              description="Create your first promotional banner with an image on the left to show offers and announcements inside the Android Dashboard."
            />
          ) : (
            <div className="space-y-3">
              {filteredItems.map((b) => {
                const itemCtr =
                  b.impressionCount > 0
                    ? `${((b.clickCount / b.impressionCount) * 100).toFixed(1)}%`
                    : "0.0%";

                return (
                  <div
                    key={b.id}
                    className="rounded-xl border border-[var(--dx-border)] bg-[var(--dx-card-secondary)] p-3 flex flex-col sm:flex-row gap-3"
                  >
                    <div className="relative w-full sm:w-44 aspect-[16/7] shrink-0 overflow-hidden rounded-lg border border-[var(--dx-border)] bg-[var(--dx-bg-primary)]">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={b.imageUrl}
                        alt={b.title}
                        className="h-full w-full object-cover"
                      />
                      <span
                        className="absolute top-1.5 left-1.5 rounded px-1.5 py-0.5 text-[10px] font-bold"
                        style={{ backgroundColor: b.accentColor, color: "#050900" }}
                      >
                        #{b.sortOrder}
                      </span>
                    </div>

                    <div className="flex-1 min-w-0 flex flex-col justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-semibold text-[var(--dx-text-primary)] truncate">
                            {b.title}
                          </span>
                          <StatusBadge
                            status={b.effectiveStatus === "paused" ? "suspended" : b.effectiveStatus}
                          />
                          {b.badgeText && (
                            <span className="rounded border border-[var(--dx-border)] bg-[var(--dx-card-primary)] px-1.5 py-0.5 text-[10px] text-[var(--dx-yellow-text)]">
                              {b.badgeText}
                            </span>
                          )}
                        </div>
                        {b.subtitle && (
                          <p className="mt-0.5 text-[11px] text-[var(--dx-text-secondary)] line-clamp-2">
                            {b.subtitle}
                          </p>
                        )}
                        <div className="mt-1.5 flex flex-wrap gap-2 text-[10px] text-[var(--dx-text-secondary)]">
                          <span className="rounded border border-[var(--dx-border)] bg-[var(--dx-card-primary)] px-1.5 py-0.5">
                            {b.placement.replace(/_/g, " ")}
                          </span>
                          <span className="rounded border border-[var(--dx-border)] bg-[var(--dx-card-primary)] px-1.5 py-0.5">
                            {b.targetAudience.replace(/_/g, " ")}
                          </span>
                          <span className="rounded border border-[var(--dx-border)] bg-[var(--dx-card-primary)] px-1.5 py-0.5 text-[var(--dx-lime-text)]">
                            {b.actionType === "coupon" && b.couponCode
                              ? `Coupon: ${b.couponCode}`
                              : b.actionType === "external_url"
                                ? "External URL"
                                : b.actionType === "screen"
                                  ? `Screen: ${b.targetScreen}`
                                  : "Display Only"}
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--dx-border)] pt-2">
                        <div className="flex flex-wrap gap-3 text-[11px] text-[var(--dx-text-secondary)]">
                          <span>
                            Views: <strong className="text-[var(--dx-text-primary)]">{b.impressionCount}</strong>
                          </span>
                          <span>
                            Clicks: <strong className="text-[var(--dx-lime-text)]">{b.clickCount}</strong>
                          </span>
                          <span>
                            CTR: <strong className="text-[var(--dx-yellow-text)]">{itemCtr}</strong>
                          </span>
                          <span>
                            {formatDate(b.startDate)}
                            {b.expiryDate ? ` → ${formatDate(b.expiryDate)}` : " → Always"}
                          </span>
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => nudgeOrder(b, -1)}
                            className="rounded p-1.5 text-[var(--dx-text-secondary)] hover:bg-[var(--dx-hover)] hover:text-[var(--dx-text-primary)] cursor-pointer"
                            title="Move up priority"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => nudgeOrder(b, 1)}
                            className="rounded p-1.5 text-[var(--dx-text-secondary)] hover:bg-[var(--dx-hover)] hover:text-[var(--dx-text-primary)] cursor-pointer"
                            title="Move down priority"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => loadIntoEditor(b)}
                            className="rounded p-1.5 text-[var(--dx-text-secondary)] hover:bg-[var(--dx-hover)] hover:text-[var(--dx-lime-text)] cursor-pointer"
                            title="Edit banner"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleActive(b)}
                            className="rounded p-1.5 text-[var(--dx-text-secondary)] hover:bg-[var(--dx-hover)] hover:text-[var(--dx-yellow-text)] cursor-pointer"
                            title={b.isActive ? "Pause banner" : "Activate banner"}
                          >
                            <Power className="h-3.5 w-3.5" />
                          </button>
                          <a
                            href={b.androidImageUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="rounded p-1.5 text-[var(--dx-text-secondary)] hover:bg-[var(--dx-hover)] hover:text-[var(--dx-text-primary)]"
                            title="Open Android image URL"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                          <button
                            type="button"
                            onClick={() => deleteBanner(b)}
                            className="rounded p-1.5 text-[var(--dx-text-secondary)] hover:bg-[var(--dx-danger-bg)] hover:text-[var(--dx-danger-text)] cursor-pointer"
                            title="Delete banner"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      </div>

      <Modal
        open={apiPreviewOpen}
        onClose={() => setApiPreviewOpen(false)}
        title="Android Dashboard Banners JSON"
        subtitle="Live response from GET /api/v1/banners?placement=home_dashboard"
        maxWidth="max-w-2xl"
      >
        <pre className="rounded-lg border border-[var(--dx-border)] bg-[var(--dx-card-secondary)] p-3 text-[11px] font-mono text-[var(--dx-lime-text)] overflow-x-auto max-h-96">
          {apiPayload}
        </pre>
      </Modal>
    </AdminShell>
  );
}
