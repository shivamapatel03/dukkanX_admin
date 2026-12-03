"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowUp,
  Code2,
  Edit3,
  ExternalLink,
  Eye,
  Image as ImageIcon,
  MousePointerClick,
  Palette,
  Plus,
  Power,
  Smartphone,
  Sparkles,
  Trash2,
  Type,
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
  BANNER_THEME_PRESETS,
  compressBannerImageFile,
  generatePresetBannerDataUrl,
  type BannerPresetKey,
  type BannerThemePreset,
} from "@/lib/banner-artwork";
import { formatDate } from "@/lib/utils";

interface BannerItem {
  id: string;
  bannerType: "image_only" | "text_card";
  title: string;
  subtitle: string;
  badgeText: string;
  imageUrl: string;
  androidImageUrl: string | null;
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
  themePreset: string;
  backgroundColor: string;
  accentColor: string;
  titleColor: string;
  subtitleColor: string;
  ctaBgColor: string;
  ctaTextColor: string;
  textAlign: "left" | "center" | "right";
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

function ColorPickerField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (hex: string) => void;
}) {
  return (
    <div className="rounded-lg border border-[var(--dx-border)] bg-[var(--dx-card-primary)] p-2">
      <div className="text-[10px] text-[var(--dx-text-secondary)] mb-1">{label}</div>
      <div className="flex items-center gap-1.5">
        <input
          type="color"
          value={/^#[0-9A-Fa-f]{6}$/.test(value) ? value : "#151515"}
          onChange={(e) => onChange(e.target.value.toUpperCase())}
          className="h-6 w-7 shrink-0 cursor-pointer rounded border border-[var(--dx-border)] bg-transparent p-0"
        />
        <input
          type="text"
          value={value}
          maxLength={7}
          onChange={(e) => onChange(e.target.value.toUpperCase())}
          className="w-full min-w-0 bg-transparent font-mono text-[11px] text-[var(--dx-text-primary)] focus:outline-none"
          placeholder="#A3F45B"
        />
      </div>
    </div>
  );
}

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
  const [typeFilter, setTypeFilter] = useState("");
  const [apiPreviewOpen, setApiPreviewOpen] = useState(false);
  const [apiPayload, setApiPayload] = useState<string>("");

  // Separate modes: Image Banner vs Text & Headings Banner
  const [editingId, setEditingId] = useState<string | null>(null);
  const [bannerType, setBannerType] = useState<"image_only" | "text_card">("image_only");
  const [title, setTitle] = useState("");
  const [subtitle, setSubtitle] = useState("");
  const [badgeText, setBadgeText] = useState("LIMITED OFFER");
  const [imageUrl, setImageUrl] = useState("");
  const [ctaText, setCtaText] = useState("");
  const [activeSlideIndex, setActiveSlideIndex] = useState(0);
  const [carouselPaused, setCarouselPaused] = useState(false);
  const [actionType, setActionType] = useState<BannerItem["actionType"]>("external_url");
  const [targetScreen, setTargetScreen] = useState<BannerItem["targetScreen"]>("subscription");
  const [actionUrl, setActionUrl] = useState("");
  const [couponCode, setCouponCode] = useState("");
  const [placement, setPlacement] = useState<BannerItem["placement"]>("home_dashboard");
  const [targetAudience, setTargetAudience] = useState<BannerItem["targetAudience"]>("all_owners");

  // Full theme & text color customization
  const [themePreset, setThemePreset] = useState("obsidian");
  const [backgroundColor, setBackgroundColor] = useState("#151515");
  const [accentColor, setAccentColor] = useState("#A3F45B");
  const [titleColor, setTitleColor] = useState("#FFFFFF");
  const [subtitleColor, setSubtitleColor] = useState("#A5A5A5");
  const [ctaBgColor, setCtaBgColor] = useState("#A3F45B");
  const [ctaTextColor, setCtaTextColor] = useState("#050900");
  const [textAlign, setTextAlign] = useState<"left" | "center" | "right">("left");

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

  function applyThemePreset(preset: BannerThemePreset) {
    setThemePreset(preset.id);
    setBackgroundColor(preset.backgroundColor);
    setAccentColor(preset.accentColor);
    setTitleColor(preset.titleColor);
    setSubtitleColor(preset.subtitleColor);
    setCtaBgColor(preset.ctaBgColor);
    setCtaTextColor(preset.ctaTextColor);
  }

  function resetForm(nextOrder?: number) {
    setEditingId(null);
    setBannerType("image_only");
    setTitle("");
    setSubtitle("");
    setBadgeText("LIMITED OFFER");
    setImageUrl("");
    setCtaText("");
    setActionType("external_url");
    setTargetScreen("subscription");
    setActionUrl("");
    setCouponCode("");
    setPlacement("home_dashboard");
    setTargetAudience("all_owners");
    applyThemePreset(BANNER_THEME_PRESETS[0]);
    setTextAlign("left");
    setSortOrder(String(nextOrder ?? items.length + 1));
    setStartDate(new Date().toISOString().slice(0, 10));
    setExpiryDate("");
    setIsActive(true);
  }

  function loadIntoEditor(b: BannerItem) {
    setEditingId(b.id);
    setBannerType(b.bannerType || "image_only");
    setTitle(b.title);
    setSubtitle(b.subtitle);
    setBadgeText(b.badgeText);
    setImageUrl(b.imageUrl || "");
    setCtaText(b.ctaText);
    setActionType(b.actionType);
    setTargetScreen(b.targetScreen);
    setActionUrl(b.actionUrl || "");
    setCouponCode(b.couponCode || "");
    setPlacement(b.placement);
    setTargetAudience(b.targetAudience);
    setThemePreset(b.themePreset || "obsidian");
    setBackgroundColor(b.backgroundColor || "#151515");
    setAccentColor(b.accentColor || "#A3F45B");
    setTitleColor(b.titleColor || "#FFFFFF");
    setSubtitleColor(b.subtitleColor || "#A5A5A5");
    setCtaBgColor(b.ctaBgColor || "#A3F45B");
    setCtaTextColor(b.ctaTextColor || "#050900");
    setTextAlign(b.textAlign || "left");
    setSortOrder(String(b.sortOrder));
    setStartDate(b.startDate.slice(0, 10));
    setExpiryDate(b.expiryDate ? b.expiryDate.slice(0, 10) : "");
    setIsActive(b.isActive);
    setError(null);
    setSuccessMsg(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function normalizeWebsiteUrl(raw: string): string {
    const trimmed = raw.trim();
    if (!trimmed) return "";
    if (/^https?:\/\//i.test(trimmed)) return trimmed;
    return `https://${trimmed}`;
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

  function applyStarterPreset(key: BannerPresetKey) {
    const preset = BANNER_PRESETS.find((p) => p.key === key);
    if (!preset) return;
    if (bannerType === "image_only") {
      const artwork = generatePresetBannerDataUrl(key);
      if (artwork) setImageUrl(artwork);
      if (!title.trim()) setTitle(preset.label);
    } else {
      setTitle(preset.title);
      setSubtitle(preset.subtitle);
      setBadgeText(preset.badgeText);
    }
    setCtaText(preset.ctaText);
    setAccentColor(preset.accentColor);
    setCtaBgColor(preset.accentColor);
    setTargetScreen(preset.targetScreen);
    setActionType(preset.actionType);
    setActionUrl(preset.sampleUrl || "");
    setError(null);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    if (bannerType === "image_only" && !imageUrl.trim()) {
      setError("Upload a banner image, generate starter artwork, or paste an image URL first.");
      return;
    }
    if (bannerType === "text_card" && title.trim().length < 2) {
      setError("Enter a Heading / Title for the Text & Headings Banner.");
      return;
    }

    const normalizedUrl = normalizeWebsiteUrl(actionUrl);
    if (actionType === "external_url" && !normalizedUrl) {
      setError("Please paste a valid website URL (e.g. https://juicecompany.com/offer) for the Explore button redirect.");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        bannerType,
        title: title.trim() || "Image Banner",
        subtitle: bannerType === "text_card" ? subtitle.trim() : "",
        badgeText: bannerType === "text_card" ? badgeText.trim() : "",
        imageUrl: bannerType === "image_only" ? imageUrl.trim() : "",
        ctaText: ctaText.trim(),
        actionType,
        targetScreen,
        actionUrl: actionType === "external_url" && normalizedUrl ? normalizedUrl : null,
        couponCode: actionType === "coupon" && couponCode.trim() ? couponCode.trim() : null,
        placement,
        targetAudience,
        themePreset,
        backgroundColor,
        accentColor,
        titleColor,
        subtitleColor,
        ctaBgColor,
        ctaTextColor,
        textAlign,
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
        setSuccessMsg("Promotional banner updated and synced to the Android dashboard.");
      } else {
        await adminFetch("/api/admin/banners", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        setSuccessMsg("Promotional banner published for the Android dashboard.");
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
    if (!window.confirm(`Delete promotional banner "${b.title}"?`)) {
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
  const activeHomeSlides = items
    .filter(
      (b) =>
        b.effectiveStatus === "active" &&
        (b.placement === "home_dashboard" || b.placement === "all")
    )
    .sort((a, b) => a.sortOrder - b.sortOrder);

  const safeSlideIndex =
    activeHomeSlides.length > 0 ? activeSlideIndex % activeHomeSlides.length : 0;

  useEffect(() => {
    if (activeHomeSlides.length <= 1 || carouselPaused) return;
    const timer = window.setInterval(() => {
      setActiveSlideIndex((prev) => (prev + 1) % activeHomeSlides.length);
    }, 4000);
    return () => window.clearInterval(timer);
  }, [activeHomeSlides.length, carouselPaused]);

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
      (b.actionUrl || "").toLowerCase().includes(q) ||
      (b.couponCode || "").toLowerCase().includes(q);
    const matchesStatus = !statusFilter || b.effectiveStatus === statusFilter;
    const matchesType = !typeFilter || b.bannerType === typeFilter;
    return matchesSearch && matchesStatus && matchesType;
  });

  const previewRedirectUrl = normalizeWebsiteUrl(actionUrl);

  return (
    <AdminShell>
      <PageHeader
        title="Dashboard Promotional Banners"
        subtitle="Create separate Image-Only Banners or custom-themed Text & Headings Banners with website redirects for the DukaanX Android dashboard"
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

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <StatCard
          label="Total Banners"
          value={items.length}
          icon={<ImageIcon className="h-4 w-4" />}
          sublabel="Image & Text banners"
        />
        <StatCard
          label="Live on App Now"
          value={liveCount}
          accent="lime"
          icon={<Smartphone className="h-4 w-4 text-[var(--dx-lime-text)]" />}
          sublabel="Visible below Quick Actions"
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
        {/* Left: Dual-Mode Promotional Banner Studio */}
        <Card className="lg:col-span-5 space-y-4">
          <div className="flex items-center justify-between border-b border-[var(--dx-border)] pb-3">
            <div>
              <h2 className="text-sm font-semibold text-[var(--dx-text-primary)] flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-[var(--dx-lime-text)]" />
                {editingId ? "Edit Promotional Banner" : "Create Dashboard Banner"}
              </h2>
              <p className="text-[11px] text-[var(--dx-text-secondary)]">
                Choose either pure Image Banner or customizable Text &amp; Headings Banner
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

          {/* TWO SEPARATE BANNER TYPE SWITCHER */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                setBannerType("image_only");
                if (ctaText === "Explore") setCtaText("");
              }}
              className={`rounded-xl border p-3 text-left transition-colors cursor-pointer ${
                bannerType === "image_only"
                  ? "border-[var(--dx-lime-text)] bg-[var(--dx-card-secondary)]"
                  : "border-[var(--dx-border)] bg-[var(--dx-card-secondary)] hover:border-[var(--dx-border-hover)]"
              }`}
            >
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--dx-text-primary)]">
                <ImageIcon className="h-4 w-4 text-[var(--dx-lime-text)]" />
                <span>Image Slide</span>
              </div>
              <p className="mt-1 text-[10px] text-[var(--dx-text-secondary)]">
                Minimal upload/URL banner slide with website click redirect
              </p>
            </button>

            <button
              type="button"
              onClick={() => {
                setBannerType("text_card");
                if (!ctaText.trim()) setCtaText("Explore");
              }}
              className={`rounded-xl border p-3 text-left transition-colors cursor-pointer ${
                bannerType === "text_card"
                  ? "border-[var(--dx-lime-text)] bg-[var(--dx-card-secondary)]"
                  : "border-[var(--dx-border)] bg-[var(--dx-card-secondary)] hover:border-[var(--dx-border-hover)]"
              }`}
            >
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--dx-text-primary)]">
                <Type className="h-4 w-4 text-[var(--dx-yellow-text)]" />
                <span>Text &amp; Headings</span>
              </div>
              <p className="mt-1 text-[10px] text-[var(--dx-text-secondary)]">
                Custom themed card with badge, heading, text &amp; CTA
              </p>
            </button>
          </div>

          {/* LIVE ANDROID PREVIEW */}
          <div className="rounded-xl border border-[var(--dx-border)] bg-[var(--dx-bg-primary)] p-3 space-y-2">
            <div className="flex items-center justify-between text-[10px] uppercase tracking-wider text-[var(--dx-text-secondary)]">
              <span className="flex items-center gap-1.5">
                <Smartphone className="h-3 w-3 text-[var(--dx-lime-text)]" />
                Live Android Preview ({bannerType === "image_only" ? "Image Only" : "Text & Headings"})
              </span>
              <span className="font-mono text-[var(--dx-text-muted)]">Slide #{sortOrder || "1"}</span>
            </div>

            {bannerType === "image_only" ? (
              <div
                className="overflow-hidden rounded-2xl border bg-[var(--dx-card-secondary)]"
                style={{ borderColor: accentColor }}
              >
                <div className="relative h-[116px] w-full flex items-center justify-center overflow-hidden">
                  {imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={imageUrl}
                      alt={title || "Image banner preview"}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="text-center px-4 py-6">
                      <ImageIcon className="h-7 w-7 mx-auto text-[var(--dx-text-muted)]" />
                      <p className="mt-1.5 text-[11px] text-[var(--dx-text-secondary)]">
                        Upload your pure banner image or pick starter artwork below
                      </p>
                    </div>
                  )}

                  {actionType !== "none" && ctaText.trim() &&
                    (actionType === "external_url" && previewRedirectUrl ? (
                      <a
                        href={previewRedirectUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="absolute bottom-2.5 right-2.5 rounded-lg px-2.5 py-1 text-[11px] font-semibold inline-flex items-center gap-1"
                        style={{ backgroundColor: ctaBgColor, color: ctaTextColor }}
                      >
                        <span>{ctaText.trim()}</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    ) : (
                      <span
                        className="absolute bottom-2.5 right-2.5 rounded-lg px-2.5 py-1 text-[11px] font-semibold"
                        style={{ backgroundColor: ctaBgColor, color: ctaTextColor }}
                      >
                        {ctaText.trim()}
                      </span>
                    ))}
                </div>
                {actionType === "external_url" && previewRedirectUrl && (
                  <div className="border-t border-[var(--dx-border)] bg-[var(--dx-card-primary)] px-3 py-1.5 text-[10px] text-[var(--dx-lime-text)] truncate">
                    Tap redirects → {previewRedirectUrl}
                  </div>
                )}
              </div>
            ) : (
              <div
                className="rounded-xl border p-4 space-y-2.5"
                style={{
                  backgroundColor,
                  borderColor: accentColor,
                  textAlign,
                }}
              >
                {badgeText.trim() && (
                  <div>
                    <span
                      className="inline-block rounded px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide"
                      style={{ backgroundColor: accentColor, color: ctaTextColor }}
                    >
                      {badgeText.trim()}
                    </span>
                  </div>
                )}
                <div className="text-sm font-bold leading-snug" style={{ color: titleColor }}>
                  {title.trim() || "Your Promotional Headline Here"}
                </div>
                {subtitle.trim() && (
                  <p className="text-xs leading-relaxed" style={{ color: subtitleColor }}>
                    {subtitle.trim()}
                  </p>
                )}
                {actionType !== "none" && ctaText.trim() && (
                  <div
                    className={`pt-1 flex ${
                      textAlign === "center"
                        ? "justify-center"
                        : textAlign === "right"
                          ? "justify-end"
                          : "justify-start"
                    }`}
                  >
                    {actionType === "external_url" && previewRedirectUrl ? (
                      <a
                        href={previewRedirectUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold hover:opacity-90"
                        style={{ backgroundColor: ctaBgColor, color: ctaTextColor }}
                      >
                        <span>{ctaText.trim()}</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    ) : (
                      <span
                        className="inline-flex items-center rounded-lg px-3 py-1.5 text-xs font-semibold"
                        style={{ backgroundColor: ctaBgColor, color: ctaTextColor }}
                      >
                        {ctaText.trim()}
                      </span>
                    )}
                  </div>
                )}
                {actionType === "external_url" && previewRedirectUrl && (
                  <div
                    className="pt-1 text-[10px] opacity-80 truncate"
                    style={{ color: subtitleColor }}
                  >
                    Redirects → {previewRedirectUrl}
                  </div>
                )}
              </div>
            )}
          </div>

          <form onSubmit={handleSubmit} className="space-y-3">
            {bannerType === "image_only" ? (
              <>
                {/* Starter Artwork Helper */}
                <div>
                  <div className="text-[11px] font-medium text-[var(--dx-text-secondary)] mb-1.5">
                    Quick Artwork Presets (Or upload your own image below)
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {BANNER_PRESETS.map((preset) => (
                      <button
                        key={preset.key}
                        type="button"
                        onClick={() => applyStarterPreset(preset.key)}
                        className="rounded-lg border border-[var(--dx-border)] bg-[var(--dx-card-secondary)] px-2.5 py-1 text-[11px] text-[var(--dx-text-primary)] hover:border-[var(--dx-lime-text)] cursor-pointer"
                      >
                        + {preset.label}
                      </button>
                    ))}
                  </div>
                </div>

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
                        ? "Uploaded image ready (or paste https:// URL)"
                        : "Or paste https://... banner image URL"
                    }
                  />
                  {imageUrl.startsWith("data:") && (
                    <div className="flex items-center justify-between text-[11px] text-[var(--dx-lime-text)]">
                      <span>Compressed banner artwork ready for Android</span>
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
                    Internal Banner Name (Admin reference only — hidden on app image)
                  </label>
                  <Input
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Summer Juice Distributor Banner"
                  />
                </div>
              </>
            ) : (
              <>
                {/* Text & Headings Controls */}
                <div>
                  <label className="block text-xs text-[var(--dx-text-secondary)] mb-1">
                    Banner Heading (Required)
                  </label>
                  <Input
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Fresh Juice Distributors — Flat 18% Retailer Margin"
                  />
                </div>

                <div>
                  <label className="block text-xs text-[var(--dx-text-secondary)] mb-1">
                    Description / Subtitle
                  </label>
                  <Textarea
                    rows={2}
                    value={subtitle}
                    onChange={(e) => setSubtitle(e.target.value)}
                    placeholder="Order summer beverage cartons directly for your shop counter..."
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
                      placeholder="PARTNER OFFER"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[var(--dx-text-secondary)] mb-1">
                      Text Alignment
                    </label>
                    <div className="grid grid-cols-3 gap-1">
                      <Button
                        type="button"
                        size="sm"
                        variant={textAlign === "left" ? "primary" : "outline"}
                        onClick={() => setTextAlign("left")}
                        title="Align Left"
                      >
                        <AlignLeft className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant={textAlign === "center" ? "primary" : "outline"}
                        onClick={() => setTextAlign("center")}
                        title="Align Center"
                      >
                        <AlignCenter className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant={textAlign === "right" ? "primary" : "outline"}
                        onClick={() => setTextAlign("right")}
                        title="Align Right"
                      >
                        <AlignRight className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>
                </div>
              </>
            )}

            {/* Full Theme & Text Color Customization Panel */}
            <div className="rounded-lg border border-[var(--dx-border)] bg-[var(--dx-card-secondary)] p-3 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[var(--dx-text-primary)] flex items-center gap-1.5">
                  <Palette className="h-3.5 w-3.5 text-[var(--dx-lime-text)]" />
                  Theme &amp; Text Color Customization
                </span>
                <span className="text-[10px] font-mono text-[var(--dx-text-secondary)]">
                  {themePreset}
                </span>
              </div>

              {/* Quick Theme Presets */}
              <div className="flex flex-wrap gap-1.5">
                {BANNER_THEME_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => applyThemePreset(preset)}
                    className={`flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[10px] cursor-pointer ${
                      themePreset === preset.id
                        ? "border-[var(--dx-lime-text)] text-[var(--dx-text-primary)] bg-[var(--dx-card-primary)]"
                        : "border-[var(--dx-border)] text-[var(--dx-text-secondary)] bg-[var(--dx-card-primary)] hover:border-[var(--dx-border-hover)]"
                    }`}
                  >
                    <span
                      className="h-2.5 w-2.5 rounded-full border border-[var(--dx-border)]"
                      style={{ backgroundColor: preset.backgroundColor }}
                    />
                    <span
                      className="h-2.5 w-2.5 rounded-full border border-[var(--dx-border)]"
                      style={{ backgroundColor: preset.accentColor }}
                    />
                    <span>{preset.label}</span>
                  </button>
                ))}
              </div>

              {/* Custom Hex Color Pickers */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {bannerType === "text_card" && (
                  <>
                    <ColorPickerField
                      label="Background"
                      value={backgroundColor}
                      onChange={(hex) => {
                        setThemePreset("custom");
                        setBackgroundColor(hex);
                      }}
                    />
                    <ColorPickerField
                      label="Heading Text"
                      value={titleColor}
                      onChange={(hex) => {
                        setThemePreset("custom");
                        setTitleColor(hex);
                      }}
                    />
                    <ColorPickerField
                      label="Body Text"
                      value={subtitleColor}
                      onChange={(hex) => {
                        setThemePreset("custom");
                        setSubtitleColor(hex);
                      }}
                    />
                  </>
                )}
                <ColorPickerField
                  label={bannerType === "text_card" ? "Border & Badge" : "Card Border"}
                  value={accentColor}
                  onChange={(hex) => {
                    setThemePreset("custom");
                    setAccentColor(hex);
                  }}
                />
                <ColorPickerField
                  label="Button Color"
                  value={ctaBgColor}
                  onChange={(hex) => {
                    setThemePreset("custom");
                    setCtaBgColor(hex);
                  }}
                />
                <ColorPickerField
                  label="Button Text"
                  value={ctaTextColor}
                  onChange={(hex) => {
                    setThemePreset("custom");
                    setCtaTextColor(hex);
                  }}
                />
              </div>
            </div>

            {/* Explore / CTA Button & Website Redirect Link */}
            <div className="rounded-lg border border-[var(--dx-border)] bg-[var(--dx-card-secondary)] p-3 space-y-2.5">
              <div className="text-xs font-medium text-[var(--dx-text-primary)]">
                Explore Button &amp; Website Redirect Link
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] text-[var(--dx-text-secondary)] mb-1">
                    Button Text {bannerType === "image_only" ? "(Leave empty for pure image tap)" : ""}
                  </label>
                  <Input
                    value={ctaText}
                    onChange={(e) => setCtaText(e.target.value)}
                    placeholder={bannerType === "image_only" ? "Explore (or leave empty)" : "Explore"}
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-[var(--dx-text-secondary)] mb-1">
                    Tap Action
                  </label>
                  <Select
                    value={actionType}
                    onChange={(e) => setActionType(e.target.value as BannerItem["actionType"])}
                  >
                    <option value="external_url">Redirect to Website URL</option>
                    <option value="screen">Open Android Screen</option>
                    <option value="coupon">Open Plans + Coupon Code</option>
                    <option value="none">Display Only (No Tap Action)</option>
                  </Select>
                </div>
              </div>

              <div>
                <label className="block text-[11px] text-[var(--dx-text-secondary)] mb-1">
                  Website Redirect URL (Optional — e.g. juice company / partner site)
                </label>
                <Input
                  value={actionUrl}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    setActionUrl(nextVal);
                    if (nextVal.trim()) {
                      setActionType("external_url");
                    } else if (actionType === "external_url") {
                      setActionType("screen");
                    }
                  }}
                  placeholder="https://juicecompany.com/offer"
                />
                <p className="mt-1 text-[10px] text-[var(--dx-text-secondary)]">
                  Paste any website URL to redirect shop owners there when tapping the banner or{" "}
                  <strong className="text-[var(--dx-text-primary)]">{ctaText.trim() || "banner"}</strong>.
                </p>
              </div>

              {actionType === "screen" && (
                <div>
                  <label className="block text-xs text-[var(--dx-text-secondary)] mb-1">
                    Destination Android Screen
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
            </div>

            {/* Placement, Audience & Schedule */}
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

            <label className="flex items-center gap-2 text-xs text-[var(--dx-text-primary)] cursor-pointer">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="accent-[#A3F45B]"
              />
              <span>Publish Active immediately on Android app</span>
            </label>

            <Button type="submit" className="w-full" disabled={saving}>
              {saving
                ? "Saving Slide..."
                : editingId
                  ? "Save Slide Changes"
                  : bannerType === "image_only"
                    ? "Publish Image Slide"
                    : "Publish Text & Headings Slide"}
            </Button>
          </form>
        </Card>

        {/* Right: Live Minimal Slides Carousel Preview & Manager */}
        <Card className="lg:col-span-7 space-y-4">
          {/* LIVE MINIMAL SLIDES PREVIEW (NO SIDE ARROWS, DOTS ONLY) */}
          <div
            className="rounded-xl border border-[var(--dx-border)] bg-[var(--dx-bg-primary)] p-3 space-y-2.5"
            onMouseEnter={() => setCarouselPaused(true)}
            onMouseLeave={() => setCarouselPaused(false)}
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-xs font-semibold text-[var(--dx-text-primary)] flex items-center gap-1.5">
                  <Smartphone className="h-3.5 w-3.5 text-[var(--dx-lime-text)]" />
                  <span>Live App Slides Preview (Minimal Card · No Side Arrows)</span>
                </div>
                <p className="text-[10px] text-[var(--dx-text-secondary)]">
                  Active slides auto-rotate in order below Quick Actions on Android. Click dots below to test slides.
                </p>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => resetForm(items.length + 1)}
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Slide</span>
              </Button>
            </div>

            {activeHomeSlides.length === 0 ? (
              <div className="h-[112px] rounded-2xl border border-dashed border-[var(--dx-border)] bg-[var(--dx-card-secondary)] flex items-center justify-center text-xs text-[var(--dx-text-secondary)]">
                No active Home Dashboard slides yet — publish or activate 1+ banners on the left.
              </div>
            ) : (
              <div className="space-y-2">
                {(() => {
                  const slide = activeHomeSlides[safeSlideIndex];
                  if (!slide) return null;
                  return (
                    <div className="mx-auto max-w-md space-y-1.5">
                      {slide.bannerType === "image_only" && slide.imageUrl ? (
                        <div
                          className="relative h-[116px] w-full overflow-hidden rounded-2xl border bg-[var(--dx-card-secondary)]"
                          style={{ borderColor: slide.accentColor || "#E4E4E7" }}
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={slide.imageUrl}
                            alt={slide.title || "Banner slide"}
                            className="h-full w-full object-cover"
                          />
                          {slide.actionType !== "none" && slide.ctaText?.trim() && (
                            <span
                              className="absolute bottom-2 right-2.5 rounded-lg px-2.5 py-1 text-[10px] font-semibold"
                              style={{
                                backgroundColor: slide.ctaBgColor || "#252525",
                                color: slide.ctaTextColor || "#FFFFFF",
                              }}
                            >
                              {slide.ctaText}
                            </span>
                          )}
                        </div>
                      ) : (
                        <div
                          className="h-[116px] w-full rounded-2xl border px-4 py-3 flex flex-col justify-between overflow-hidden"
                          style={{
                            backgroundColor: slide.backgroundColor || "#151515",
                            borderColor: slide.accentColor || "#A3F45B",
                            textAlign: slide.textAlign || "left",
                          }}
                        >
                          <div className="space-y-0.5 min-w-0">
                            {slide.badgeText?.trim() && (
                              <span
                                className="inline-block rounded px-1.5 py-0.5 text-[9px] font-bold uppercase"
                                style={{
                                  backgroundColor: slide.accentColor || "#A3F45B",
                                  color: slide.ctaTextColor || "#050900",
                                }}
                              >
                                {slide.badgeText}
                              </span>
                            )}
                            <div
                              className="text-xs font-bold truncate"
                              style={{ color: slide.titleColor || "#FFFFFF" }}
                            >
                              {slide.title}
                            </div>
                            {slide.subtitle && (
                              <div
                                className="text-[11px] line-clamp-1 opacity-90"
                                style={{ color: slide.subtitleColor || "#A5A5A5" }}
                              >
                                {slide.subtitle}
                              </div>
                            )}
                          </div>
                          {slide.actionType !== "none" && slide.ctaText?.trim() && (
                            <div
                              className={`flex ${
                                slide.textAlign === "center"
                                  ? "justify-center"
                                  : slide.textAlign === "right"
                                    ? "justify-end"
                                    : "justify-start"
                              }`}
                            >
                              <span
                                className="rounded-lg px-2.5 py-1 text-[10px] font-semibold"
                                style={{
                                  backgroundColor: slide.ctaBgColor || "#A3F45B",
                                  color: slide.ctaTextColor || "#050900",
                                }}
                              >
                                {slide.ctaText}
                              </span>
                            </div>
                          )}
                        </div>
                      )}

                      <div className="flex items-center justify-between text-[10px] text-[var(--dx-text-secondary)] px-1">
                        <span>
                          Slide {safeSlideIndex + 1} of {activeHomeSlides.length} (Order #{slide.sortOrder})
                        </span>
                        <span className="truncate max-w-[230px] text-[var(--dx-lime-text)]">
                          {slide.actionType === "external_url" && slide.actionUrl
                            ? `Tap → ${slide.actionUrl}`
                            : slide.actionType === "coupon" && slide.couponCode
                              ? `Tap → Coupon ${slide.couponCode}`
                              : slide.actionType === "screen"
                                ? `Tap → ${slide.targetScreen}`
                                : "Tap → Display only"}
                        </span>
                      </div>

                      {activeHomeSlides.length > 1 && (
                        <div className="flex items-center justify-center gap-1.5 pt-0.5">
                          {activeHomeSlides.map((dotSlide, idx) => (
                            <button
                              key={dotSlide.id}
                              type="button"
                              aria-label={`Preview slide ${idx + 1}`}
                              onClick={() => setActiveSlideIndex(idx)}
                              className={`h-1.5 rounded-full transition-all cursor-pointer ${
                                idx === safeSlideIndex
                                  ? "w-4 bg-[var(--dx-lime-text)]"
                                  : "w-1.5 bg-[var(--dx-border-hover)]"
                              }`}
                            />
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>
            )}
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div>
              <h2 className="text-sm font-semibold text-[var(--dx-text-primary)]">
                App Banner Slides &amp; Analytics
              </h2>
              <p className="text-[11px] text-[var(--dx-text-secondary)]">
                Android endpoint: <code className="font-mono text-[var(--dx-lime-text)]">GET /api/v1/banners</code>
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search banners..."
                className="w-36 sm:w-44"
              />
              <Select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                className="w-28"
              >
                <option value="">All Types</option>
                <option value="image_only">Image</option>
                <option value="text_card">Text Card</option>
              </Select>
              <Select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="w-28"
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
              description="Choose Image Banner or Text & Headings Banner on the left to publish promotional offers below Quick Actions in the Android app."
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
                    {b.bannerType === "image_only" && b.imageUrl ? (
                      <div
                        className="relative w-full sm:w-44 aspect-[16/7] shrink-0 overflow-hidden rounded-lg border bg-[var(--dx-bg-primary)]"
                        style={{ borderColor: b.accentColor }}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={b.imageUrl}
                          alt={b.title}
                          className="h-full w-full object-cover"
                        />
                        <span
                          className="absolute top-1.5 left-1.5 rounded px-1.5 py-0.5 text-[10px] font-bold"
                          style={{ backgroundColor: b.accentColor, color: b.ctaTextColor || "#050900" }}
                        >
                          Slide #{b.sortOrder}
                        </span>
                      </div>
                    ) : (
                      <div
                        className="relative w-full sm:w-44 shrink-0 rounded-lg border p-2.5 flex flex-col justify-between min-h-[84px]"
                        style={{
                          backgroundColor: b.backgroundColor || "#151515",
                          borderColor: b.accentColor || "#A3F45B",
                          textAlign: b.textAlign || "left",
                        }}
                      >
                        <div className="text-[11px] font-bold line-clamp-2" style={{ color: b.titleColor || "#FFFFFF" }}>
                          {b.title}
                        </div>
                        <div className="mt-1 flex items-center justify-between gap-1">
                          <span className="text-[9px] font-mono opacity-80" style={{ color: b.subtitleColor || "#A5A5A5" }}>
                            #{b.sortOrder}
                          </span>
                          {b.ctaText && (
                            <span
                              className="rounded px-1.5 py-0.5 text-[9px] font-semibold"
                              style={{
                                backgroundColor: b.ctaBgColor || "#A3F45B",
                                color: b.ctaTextColor || "#050900",
                              }}
                            >
                              {b.ctaText}
                            </span>
                          )}
                        </div>
                      </div>
                    )}

                    <div className="flex-1 min-w-0 flex flex-col justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-semibold text-[var(--dx-text-primary)] truncate">
                            {b.title}
                          </span>
                          <span className="rounded border border-[var(--dx-border)] bg-[var(--dx-card-primary)] px-1.5 py-0.5 text-[10px] text-[var(--dx-text-secondary)]">
                            {b.bannerType === "text_card" ? "Text Banner" : "Image Banner"}
                          </span>
                          <StatusBadge
                            status={b.effectiveStatus === "paused" ? "suspended" : b.effectiveStatus}
                          />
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
                          <span className="rounded border border-[var(--dx-border)] bg-[var(--dx-card-primary)] px-1.5 py-0.5 text-[var(--dx-lime-text)] truncate max-w-[240px]">
                            {b.actionType === "coupon" && b.couponCode
                              ? `Coupon: ${b.couponCode}`
                              : b.actionType === "external_url" && b.actionUrl
                                ? `${b.ctaText || "Tap"} → ${b.actionUrl}`
                                : b.actionType === "screen"
                                  ? `${b.ctaText || "Tap"} → ${b.targetScreen}`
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
                          {(b.actionType === "external_url" && b.actionUrl) || b.androidImageUrl ? (
                            <a
                              href={(b.actionType === "external_url" && b.actionUrl) || b.androidImageUrl!}
                              target="_blank"
                              rel="noreferrer"
                              className="rounded p-1.5 text-[var(--dx-text-secondary)] hover:bg-[var(--dx-hover)] hover:text-[var(--dx-text-primary)]"
                              title={
                                b.actionType === "external_url" && b.actionUrl
                                  ? "Open website redirect URL"
                                  : "Open Android image URL"
                              }
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                            </a>
                          ) : null}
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
