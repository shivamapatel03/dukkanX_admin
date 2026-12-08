import { and, asc, desc, eq, isNull } from "drizzle-orm";
import { getDb } from "@/server/db";
import {
  websiteAnnouncements,
  websiteAnnouncementSettings,
} from "@/server/db/schema";

export async function getOrCreateWebsiteAnnouncementSettings() {
  const db = getDb();
  const [existing] = await db
    .select()
    .from(websiteAnnouncementSettings)
    .where(eq(websiteAnnouncementSettings.settingKey, "default"))
    .limit(1);

  if (existing) return existing;

  const [created] = await db
    .insert(websiteAnnouncementSettings)
    .values({ settingKey: "default" })
    .onConflictDoNothing({ target: websiteAnnouncementSettings.settingKey })
    .returning();

  if (created) return created;

  const [fallback] = await db
    .select()
    .from(websiteAnnouncementSettings)
    .where(eq(websiteAnnouncementSettings.settingKey, "default"))
    .limit(1);

  return fallback;
}

export interface PublicAnnouncementRow {
  id: string;
  badge: string;
  version: string;
  title: string;
  summary: string;
  actionLabel: string;
  actionUrl: string;
  isPinned: boolean;
  showInPopup: boolean;
  publishedAt: Date;
  updatedAt: Date;
}

export interface AnnouncementSettingsRow {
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
  updatedAt: Date;
}

export function buildPublicPopupPayload(
  settings: AnnouncementSettingsRow,
  rows: PublicAnnouncementRow[]
) {
  const spotlight =
    rows.find((item) => item.showInPopup) ??
    rows.find((item) => item.isPinned) ??
    rows[0] ??
    null;

  if (!settings.popupEnabled) {
    return {
      enabled: false,
      badge: settings.popupBadge,
      version: settings.testBuildVersion,
      title: settings.popupTitle,
      message: settings.popupMessage,
      ctaText: settings.popupCtaText,
      ctaHref: "/announcements",
      announcementId: null,
    };
  }

  const useSpotlight = Boolean(spotlight?.showInPopup);
  return {
    enabled: true,
    badge: (useSpotlight ? spotlight!.badge : settings.popupBadge) || "App Update",
    version: useSpotlight ? spotlight!.version : settings.testBuildVersion,
    title: useSpotlight ? spotlight!.title : settings.popupTitle,
    message: useSpotlight ? spotlight!.summary : settings.popupMessage,
    ctaText: settings.popupCtaText || "View Updates",
    ctaHref: "/announcements",
    announcementId: useSpotlight ? spotlight!.id : null,
  };
}

export async function getPublicWebsiteAnnouncementsPayload() {
  const db = getDb();
  const [settings, rows] = await Promise.all([
    getOrCreateWebsiteAnnouncementSettings(),
    db
      .select()
      .from(websiteAnnouncements)
      .where(
        and(
          isNull(websiteAnnouncements.deletedAt),
          eq(websiteAnnouncements.isPublished, true)
        )
      )
      .orderBy(
        desc(websiteAnnouncements.isPinned),
        asc(websiteAnnouncements.sortOrder),
        desc(websiteAnnouncements.publishedAt)
      ),
  ]);

  const popup = buildPublicPopupPayload(settings, rows);

  return {
    settings: {
      pageTitle: settings.pageTitle,
      pageSubtitle: settings.pageSubtitle,
      testAppCtaLabel: settings.testAppCtaLabel,
      testAppUrl: settings.testAppUrl,
      testBuildVersion: settings.testBuildVersion,
      popupEnabled: settings.popupEnabled,
      updatedAt: settings.updatedAt.toISOString(),
    },
    popup,
    announcements: rows.map((row) => ({
      id: row.id,
      badge: row.badge,
      version: row.version,
      title: row.title,
      summary: row.summary,
      actionLabel: row.actionLabel,
      actionUrl: row.actionUrl,
      isPinned: row.isPinned,
      showInPopup: row.showInPopup,
      publishedAt: row.publishedAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    })),
  };
}
