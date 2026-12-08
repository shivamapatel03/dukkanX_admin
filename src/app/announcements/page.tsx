"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  Megaphone,
  Pin,
  Plus,
  Save,
  Sparkles,
  Trash2,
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
import { formatDateTime } from "@/lib/utils";

interface AnnouncementSettings {
  id: string;
  pageTitle: string;
  pageSubtitle: string;
  testAppCtaLabel: string;
  testAppUrl: string;
  testBuildVersion: string;
  popupEnabled: boolean;
  popupBadge: string;
  popupTitle: string;
  popupMessage: string;
  popupCtaText: string;
  updatedAt: string;
}

interface AnnouncementItem {
  id: string;
  badge: string;
  version: string;
  title: string;
  summary: string;
  actionLabel: string;
  actionUrl: string;
  isPinned: boolean;
  showInPopup: boolean;
  isPublished: boolean;
  sortOrder: number;
  publishedAt: string;
  updatedAt: string;
}

const BADGE_OPTIONS = [
  "App Update",
  "New Release",
  "Beta Build",
  "Feature",
  "Improvement",
  "Maintenance",
];

export default function WebsiteAnnouncementsAdminPage() {
  const [settings, setSettings] = useState<AnnouncementSettings | null>(null);
  const [items, setItems] = useState<AnnouncementItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  // Settings form fields
  const [pageTitle, setPageTitle] = useState("");
  const [pageSubtitle, setPageSubtitle] = useState("");
  const [testAppCtaLabel, setTestAppCtaLabel] = useState("");
  const [testAppUrl, setTestAppUrl] = useState("");
  const [testBuildVersion, setTestBuildVersion] = useState("");
  const [popupEnabled, setPopupEnabled] = useState(true);
  const [popupBadge, setPopupBadge] = useState("");
  const [popupTitle, setPopupTitle] = useState("");
  const [popupMessage, setPopupMessage] = useState("");
  const [popupCtaText, setPopupCtaText] = useState("");
  const [savingSettings, setSavingSettings] = useState(false);

  // Create/Edit Modal State
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<AnnouncementItem | null>(null);
  const [formBadge, setFormBadge] = useState("App Update");
  const [formVersion, setFormVersion] = useState("");
  const [formTitle, setFormTitle] = useState("");
  const [formSummary, setFormSummary] = useState("");
  const [formActionLabel, setFormActionLabel] = useState("");
  const [formActionUrl, setFormActionUrl] = useState("");
  const [formSortOrder, setFormSortOrder] = useState("0");
  const [formIsPinned, setFormIsPinned] = useState(false);
  const [formShowInPopup, setFormShowInPopup] = useState(false);
  const [formIsPublished, setFormIsPublished] = useState(true);
  const [submittingModal, setSubmittingModal] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await adminFetch<{
        settings: AnnouncementSettings;
        items: AnnouncementItem[];
      }>("/api/admin/website-announcements");

      setSettings(data.settings);
      setItems(data.items);

      setPageTitle(data.settings.pageTitle);
      setPageSubtitle(data.settings.pageSubtitle);
      setTestAppCtaLabel(data.settings.testAppCtaLabel);
      setTestAppUrl(data.settings.testAppUrl);
      setTestBuildVersion(data.settings.testBuildVersion);
      setPopupEnabled(data.settings.popupEnabled);
      setPopupBadge(data.settings.popupBadge);
      setPopupTitle(data.settings.popupTitle);
      setPopupMessage(data.settings.popupMessage);
      setPopupCtaText(data.settings.popupCtaText);
    } catch (err) {
      setError(
        err instanceof ClientApiError
          ? err.message
          : "Failed to load website announcements"
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  function flashSaved(msg: string) {
    setSavedNotice(msg);
    setTimeout(() => setSavedNotice(null), 3500);
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    setSavingSettings(true);
    setError(null);
    try {
      const res = await adminFetch<{ settings: AnnouncementSettings }>(
        "/api/admin/website-announcements/settings",
        {
          method: "PATCH",
          body: JSON.stringify({
            pageTitle,
            pageSubtitle,
            testAppCtaLabel,
            testAppUrl,
            testBuildVersion,
            popupEnabled,
            popupBadge,
            popupTitle,
            popupMessage,
            popupCtaText,
          }),
        }
      );
      setSettings(res.settings);
      flashSaved("Website popup and announcements page settings saved.");
    } catch (err) {
      setError(err instanceof ClientApiError ? err.message : "Failed to save settings");
    } finally {
      setSavingSettings(false);
    }
  }

  function openCreateModal() {
    setEditingItem(null);
    setFormBadge("App Update");
    setFormVersion(testBuildVersion || "v1.0.0");
    setFormTitle("");
    setFormSummary("");
    setFormActionLabel("");
    setFormActionUrl("");
    setFormSortOrder("0");
    setFormIsPinned(false);
    setFormShowInPopup(false);
    setFormIsPublished(true);
    setModalOpen(true);
  }

  function openEditModal(item: AnnouncementItem) {
    setEditingItem(item);
    setFormBadge(item.badge);
    setFormVersion(item.version);
    setFormTitle(item.title);
    setFormSummary(item.summary);
    setFormActionLabel(item.actionLabel);
    setFormActionUrl(item.actionUrl);
    setFormSortOrder(String(item.sortOrder));
    setFormIsPinned(item.isPinned);
    setFormShowInPopup(item.showInPopup);
    setFormIsPublished(item.isPublished);
    setModalOpen(true);
  }

  async function handleSaveAnnouncement(e: React.FormEvent) {
    e.preventDefault();
    setSubmittingModal(true);
    setError(null);
    try {
      const payload = {
        badge: formBadge,
        version: formVersion,
        title: formTitle,
        summary: formSummary,
        actionLabel: formActionLabel,
        actionUrl: formActionUrl,
        sortOrder: Number.parseInt(formSortOrder, 10) || 0,
        isPinned: formIsPinned,
        showInPopup: formShowInPopup,
        isPublished: formIsPublished,
      };

      if (editingItem) {
        await adminFetch(`/api/admin/website-announcements/${editingItem.id}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        flashSaved("Announcement updated.");
      } else {
        await adminFetch("/api/admin/website-announcements", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        flashSaved("New app update published to dukkanweb.");
      }

      setModalOpen(false);
      await loadData();
    } catch (err) {
      setError(
        err instanceof ClientApiError ? err.message : "Failed to save announcement"
      );
    } finally {
      setSubmittingModal(false);
    }
  }

  async function handleQuickPatch(
    item: AnnouncementItem,
    patch: Partial<Pick<AnnouncementItem, "isPublished" | "isPinned" | "showInPopup">>,
    notice: string
  ) {
    setError(null);
    try {
      await adminFetch(`/api/admin/website-announcements/${item.id}`, {
        method: "PATCH",
        body: JSON.stringify(patch),
      });
      flashSaved(notice);
      await loadData();
    } catch (err) {
      setError(err instanceof ClientApiError ? err.message : "Failed to update item");
    }
  }

  async function handleDelete(item: AnnouncementItem) {
    setError(null);
    try {
      await adminFetch(`/api/admin/website-announcements/${item.id}`, {
        method: "DELETE",
      });
      flashSaved(`Deleted "${item.title}".`);
      await loadData();
    } catch (err) {
      setError(err instanceof ClientApiError ? err.message : "Failed to delete announcement");
    }
  }

  const publishedCount = items.filter((i) => i.isPublished).length;
  const pinnedCount = items.filter((i) => i.isPinned).length;
  const spotlightItem = items.find((i) => i.showInPopup && i.isPublished);

  return (
    <AdminShell>
      <div className="space-y-6">
        <PageHeader
          title="Website Announcements & App Updates"
          subtitle="Control the dukkanweb bottom announcement popup and the live /announcements page from one place."
          actions={
            <Button onClick={openCreateModal}>
              <Plus className="h-4 w-4" />
              New Update / Announcement
            </Button>
          }
        />

        {error && <ErrorBanner message={error} />}

        {savedNotice && (
          <div className="flex items-center gap-2 rounded-lg border border-[var(--dx-success-border)] bg-[var(--dx-success-bg)] px-3.5 py-2.5 text-xs text-[var(--dx-success-text)]">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{savedNotice}</span>
          </div>
        )}

        {loading && !settings ? (
          <LoadingState label="Loading website announcements console..." />
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <StatCard
                label="Published Updates"
                value={publishedCount}
                sublabel={`${items.length} total items`}
                accent="lime"
                icon={<Megaphone className="h-4 w-4" />}
              />
              <StatCard
                label="Pinned Items"
                value={pinnedCount}
                sublabel="Highlighted at top"
                icon={<Pin className="h-4 w-4" />}
              />
              <StatCard
                label="Main Page Popup"
                value={popupEnabled ? "Active" : "Hidden"}
                sublabel={
                  spotlightItem
                    ? `Spotlight: ${spotlightItem.title.slice(0, 26)}`
                    : "Using default popup text"
                }
                accent={popupEnabled ? "lime" : "default"}
                icon={<Sparkles className="h-4 w-4" />}
              />
              <StatCard
                label="Latest Build Tag"
                value={testBuildVersion || "—"}
                sublabel="Shown on /announcements"
                accent="yellow"
              />
            </div>

            <form onSubmit={handleSaveSettings} className="grid gap-4 lg:grid-cols-2">
              <Card className="space-y-4">
                <div className="flex items-center justify-between gap-3 border-b border-[var(--dx-border)] pb-3">
                  <div>
                    <h2 className="text-sm font-semibold text-[var(--dx-text-primary)]">
                      Main Page Bottom Popup
                    </h2>
                    <p className="text-xs text-[var(--dx-text-secondary)]">
                      Controls the floating announcement bar shown below the hero on dukkanweb.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPopupEnabled((prev) => !prev)}
                    className={`rounded-full border px-3 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                      popupEnabled
                        ? "border-[var(--dx-success-border)] bg-[var(--dx-success-bg)] text-[var(--dx-success-text)]"
                        : "border-[var(--dx-border)] bg-[var(--dx-card-secondary)] text-[var(--dx-text-secondary)]"
                    }`}
                  >
                    {popupEnabled ? "Popup ON" : "Popup OFF"}
                  </button>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs text-[var(--dx-text-secondary)]">
                      Popup Badge
                    </label>
                    <Input
                      value={popupBadge}
                      onChange={(e) => setPopupBadge(e.target.value)}
                      placeholder="App Update"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-[var(--dx-text-secondary)]">
                      Popup CTA Button Label
                    </label>
                    <Input
                      value={popupCtaText}
                      onChange={(e) => setPopupCtaText(e.target.value)}
                      placeholder="View Updates"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs text-[var(--dx-text-secondary)]">
                    Default Popup Title (used when no post has Spotlight enabled)
                  </label>
                  <Input
                    value={popupTitle}
                    onChange={(e) => setPopupTitle(e.target.value)}
                    placeholder="DukaanX Latest Update Available"
                    required
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs text-[var(--dx-text-secondary)]">
                    Default Popup Message
                  </label>
                  <Textarea
                    rows={2}
                    value={popupMessage}
                    onChange={(e) => setPopupMessage(e.target.value)}
                    placeholder="Explore the latest billing, Khata, and subscription updates..."
                  />
                </div>
              </Card>

              <Card className="space-y-4">
                <div className="border-b border-[var(--dx-border)] pb-3">
                  <h2 className="text-sm font-semibold text-[var(--dx-text-primary)]">
                    Announcements Page Header & Test App Link
                  </h2>
                  <p className="text-xs text-[var(--dx-text-secondary)]">
                    Controls the /announcements page opened when visitors click &quot;Test App&quot;.
                  </p>
                </div>

                <div>
                  <label className="mb-1 block text-xs text-[var(--dx-text-secondary)]">
                    Page Heading
                  </label>
                  <Input
                    value={pageTitle}
                    onChange={(e) => setPageTitle(e.target.value)}
                    placeholder="DukaanX App Updates & Announcements"
                    required
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs text-[var(--dx-text-secondary)]">
                    Page Subtitle
                  </label>
                  <Textarea
                    rows={2}
                    value={pageSubtitle}
                    onChange={(e) => setPageSubtitle(e.target.value)}
                    placeholder="Follow the latest DukaanX app builds and release notes."
                  />
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs text-[var(--dx-text-secondary)]">
                      Test Build Version
                    </label>
                    <Input
                      value={testBuildVersion}
                      onChange={(e) => setTestBuildVersion(e.target.value)}
                      placeholder="v1.0.0 Beta"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-[var(--dx-text-secondary)]">
                      Test App Button Label
                    </label>
                    <Input
                      value={testAppCtaLabel}
                      onChange={(e) => setTestAppCtaLabel(e.target.value)}
                      placeholder="Download Test Build"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs text-[var(--dx-text-secondary)]">
                    Test App / APK Download URL (optional)
                  </label>
                  <Input
                    value={testAppUrl}
                    onChange={(e) => setTestAppUrl(e.target.value)}
                    placeholder="https://play.google.com/... or direct APK URL"
                  />
                </div>

                <div className="flex justify-end pt-1">
                  <Button type="submit" disabled={savingSettings}>
                    <Save className="h-4 w-4" />
                    {savingSettings ? "Saving..." : "Save Website Settings"}
                  </Button>
                </div>
              </Card>
            </form>

            <Card className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-[var(--dx-text-primary)]">
                    App Update & Announcement Posts ({items.length})
                  </h2>
                  <p className="text-xs text-[var(--dx-text-secondary)]">
                    Posts marked &quot;Published&quot; appear immediately on dukkanweb /announcements.
                  </p>
                </div>
              </div>

              {items.length === 0 ? (
                <EmptyState
                  title="No website announcements yet"
                  description="Publish your first DukaanX app update or announcement so visitors see live release notes after clicking Test App."
                  action={
                    <Button onClick={openCreateModal}>
                      <Plus className="h-4 w-4" />
                      Create First Announcement
                    </Button>
                  }
                />
              ) : (
                <div className="space-y-3">
                  {items.map((item) => (
                    <div
                      key={item.id}
                      className="flex flex-col gap-3 rounded-xl border border-[var(--dx-border)] bg-[var(--dx-card-secondary)] p-4 lg:flex-row lg:items-start lg:justify-between"
                    >
                      <div className="space-y-1.5 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <StatusBadge
                            status={item.isPublished ? "active" : "paused"}
                          />
                          <span className="rounded-md border border-[var(--dx-border)] bg-[var(--dx-card-primary)] px-2 py-0.5 text-[11px] font-medium text-[var(--dx-text-primary)]">
                            {item.badge}
                          </span>
                          {item.version && (
                            <span className="text-[11px] font-medium text-[var(--dx-info-text)]">
                              {item.version}
                            </span>
                          )}
                          {item.isPinned && (
                            <span className="inline-flex items-center gap-1 rounded-md bg-[var(--dx-warning-bg)] border border-[var(--dx-warning-border)] px-2 py-0.5 text-[11px] font-medium text-[var(--dx-warning-text)]">
                              <Pin className="h-3 w-3" /> Pinned
                            </span>
                          )}
                          {item.showInPopup && (
                            <span className="inline-flex items-center gap-1 rounded-md bg-[var(--dx-success-bg)] border border-[var(--dx-success-border)] px-2 py-0.5 text-[11px] font-medium text-[var(--dx-success-text)]">
                              <Sparkles className="h-3 w-3" /> Popup Spotlight
                            </span>
                          )}
                        </div>

                        <h3 className="text-sm font-semibold text-[var(--dx-text-primary)]">
                          {item.title}
                        </h3>
                        <p className="whitespace-pre-line text-xs text-[var(--dx-text-secondary)]">
                          {item.summary}
                        </p>

                        <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] text-[var(--dx-text-muted)]">
                          <span>Published {formatDateTime(item.publishedAt)}</span>
                          {item.actionUrl && (
                            <span className="inline-flex items-center gap-1 text-[var(--dx-info-text)]">
                              <ExternalLink className="h-3 w-3" />
                              {item.actionLabel || "Action link"}: {item.actionUrl}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <Button
                          size="sm"
                          variant={item.showInPopup ? "primary" : "outline"}
                          onClick={() =>
                            handleQuickPatch(
                              item,
                              { showInPopup: !item.showInPopup },
                              item.showInPopup
                                ? "Removed from popup spotlight."
                                : "Set as active bottom popup spotlight."
                            )
                          }
                        >
                          <Sparkles className="h-3.5 w-3.5" />
                          {item.showInPopup ? "In Popup" : "Set Popup"}
                        </Button>

                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            handleQuickPatch(
                              item,
                              { isPinned: !item.isPinned },
                              item.isPinned ? "Unpinned." : "Pinned to top."
                            )
                          }
                        >
                          <Pin className="h-3.5 w-3.5" />
                          {item.isPinned ? "Unpin" : "Pin"}
                        </Button>

                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            handleQuickPatch(
                              item,
                              { isPublished: !item.isPublished },
                              item.isPublished ? "Hidden from website." : "Published to website."
                            )
                          }
                        >
                          {item.isPublished ? (
                            <>
                              <EyeOff className="h-3.5 w-3.5" /> Hide
                            </>
                          ) : (
                            <>
                              <Eye className="h-3.5 w-3.5" /> Publish
                            </>
                          )}
                        </Button>

                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => openEditModal(item)}
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          Edit
                        </Button>

                        <Button
                          size="sm"
                          variant="danger"
                          onClick={() => handleDelete(item)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </>
        )}

        <Modal
          open={modalOpen}
          onClose={() => setModalOpen(false)}
          title={editingItem ? "Edit Website Announcement" : "Create App Update / Announcement"}
          subtitle="Published posts appear on dukkanweb /announcements and can spotlight the home popup."
          maxWidth="max-w-xl"
        >
          <form onSubmit={handleSaveAnnouncement} className="space-y-3.5">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs text-[var(--dx-text-secondary)]">
                  Category Badge
                </label>
                <Select
                  value={formBadge}
                  onChange={(e) => setFormBadge(e.target.value)}
                >
                  {BADGE_OPTIONS.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <label className="mb-1 block text-xs text-[var(--dx-text-secondary)]">
                  App Version (optional)
                </label>
                <Input
                  value={formVersion}
                  onChange={(e) => setFormVersion(e.target.value)}
                  placeholder="e.g. v1.2.0"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs text-[var(--dx-text-secondary)]">
                Title *
              </label>
              <Input
                value={formTitle}
                onChange={(e) => setFormTitle(e.target.value)}
                placeholder="e.g. Direct WhatsApp Bill Sharing & Faster Checkout"
                required
              />
            </div>

            <div>
              <label className="mb-1 block text-xs text-[var(--dx-text-secondary)]">
                Update Notes / Message *
              </label>
              <Textarea
                rows={4}
                value={formSummary}
                onChange={(e) => setFormSummary(e.target.value)}
                placeholder="Write release notes or instructions for testing the app..."
                required
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs text-[var(--dx-text-secondary)]">
                  Link Button Label (optional)
                </label>
                <Input
                  value={formActionLabel}
                  onChange={(e) => setFormActionLabel(e.target.value)}
                  placeholder="e.g. Download APK"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-[var(--dx-text-secondary)]">
                  Link URL (optional)
                </label>
                <Input
                  value={formActionUrl}
                  onChange={(e) => setFormActionUrl(e.target.value)}
                  placeholder="https://..."
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3 pt-1">
              <label className="flex items-center gap-2 text-xs text-[var(--dx-text-primary)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={formIsPublished}
                  onChange={(e) => setFormIsPublished(e.target.checked)}
                />
                Publish live
              </label>
              <label className="flex items-center gap-2 text-xs text-[var(--dx-text-primary)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={formIsPinned}
                  onChange={(e) => setFormIsPinned(e.target.checked)}
                />
                Pin to top
              </label>
              <label className="flex items-center gap-2 text-xs text-[var(--dx-text-primary)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={formShowInPopup}
                  onChange={(e) => setFormShowInPopup(e.target.checked)}
                />
                Show in home popup
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-[var(--dx-border)]">
              <Button variant="outline" onClick={() => setModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={submittingModal}>
                {submittingModal
                  ? "Saving..."
                  : editingItem
                    ? "Save Changes"
                    : "Publish Announcement"}
              </Button>
            </div>
          </form>
        </Modal>
      </div>
    </AdminShell>
  );
}
