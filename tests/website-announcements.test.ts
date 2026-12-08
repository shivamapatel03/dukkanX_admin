import { describe, it, expect } from "vitest";
import {
  buildPublicPopupPayload,
  type AnnouncementSettingsRow,
  type PublicAnnouncementRow,
} from "@/server/services/website-announcement.service";
import {
  adminWebsiteAnnouncementCreateSchema,
  adminWebsiteAnnouncementSettingsSchema,
} from "@/server/validators/schemas";

const BASE_SETTINGS: AnnouncementSettingsRow = {
  pageTitle: "DukaanX App Updates",
  pageSubtitle: "Latest releases",
  testAppCtaLabel: "Download APK",
  testAppUrl: "https://example.com/app.apk",
  testBuildVersion: "v1.1.0",
  popupEnabled: true,
  popupBadge: "Update",
  popupTitle: "Default Popup Title",
  popupMessage: "Default popup summary",
  popupCtaText: "View Updates",
  updatedAt: new Date("2026-12-08T10:00:00Z"),
};

describe("Website Announcements & Popup Controls", () => {
  it("uses spotlight announcement for bottom popup when showInPopup is true", () => {
    const rows: PublicAnnouncementRow[] = [
      {
        id: "ann-1",
        badge: "New Release",
        version: "v1.2.0",
        title: "v1.2.0 Billing Update",
        summary: "Direct WhatsApp bill sharing is now live.",
        actionLabel: "Download",
        actionUrl: "https://example.com/v120",
        isPinned: true,
        showInPopup: true,
        publishedAt: new Date("2026-12-08T11:00:00Z"),
        updatedAt: new Date("2026-12-08T11:00:00Z"),
      },
    ];

    const popup = buildPublicPopupPayload(BASE_SETTINGS, rows);
    expect(popup.enabled).toBe(true);
    expect(popup.announcementId).toBe("ann-1");
    expect(popup.badge).toBe("New Release");
    expect(popup.version).toBe("v1.2.0");
    expect(popup.title).toBe("v1.2.0 Billing Update");
    expect(popup.ctaHref).toBe("/announcements");
  });

  it("falls back to admin default popup settings when no post has showInPopup", () => {
    const rows: PublicAnnouncementRow[] = [
      {
        id: "ann-2",
        badge: "Feature",
        version: "v1.0.5",
        title: "Khata Cleanup",
        summary: "Clean timeline rows",
        actionLabel: "",
        actionUrl: "",
        isPinned: false,
        showInPopup: false,
        publishedAt: new Date("2026-12-08T09:00:00Z"),
        updatedAt: new Date("2026-12-08T09:00:00Z"),
      },
    ];

    const popup = buildPublicPopupPayload(BASE_SETTINGS, rows);
    expect(popup.enabled).toBe(true);
    expect(popup.announcementId).toBeNull();
    expect(popup.title).toBe("Default Popup Title");
    expect(popup.message).toBe("Default popup summary");
  });

  it("disables popup cleanly when popupEnabled is false", () => {
    const popup = buildPublicPopupPayload({ ...BASE_SETTINGS, popupEnabled: false }, []);
    expect(popup.enabled).toBe(false);
  });

  it("validates admin create and settings payloads with Zod", () => {
    const parsedItem = adminWebsiteAnnouncementCreateSchema.parse({
      badge: "Beta Build",
      version: "v2.0.0",
      title: "Test Build Ready",
      summary: "Install the beta build and share feedback.",
      isPinned: true,
      showInPopup: true,
    });
    expect(parsedItem.isPublished).toBe(true);
    expect(parsedItem.showInPopup).toBe(true);

    const parsedSettings = adminWebsiteAnnouncementSettingsSchema.parse({
      popupEnabled: false,
      pageTitle: "Release Notes",
    });
    expect(parsedSettings.popupEnabled).toBe(false);
  });
});
