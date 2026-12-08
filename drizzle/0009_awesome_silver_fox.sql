CREATE TABLE "website_announcement_settings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"setting_key" varchar(64) NOT NULL,
	"page_title" varchar(160) DEFAULT 'DukaanX App Updates & Announcements' NOT NULL,
	"page_subtitle" text DEFAULT 'Follow the latest DukaanX app builds, feature drops, and release announcements directly from the team.' NOT NULL,
	"test_app_cta_label" varchar(64) DEFAULT 'Download Test Build' NOT NULL,
	"test_app_url" text DEFAULT '' NOT NULL,
	"test_build_version" varchar(64) DEFAULT 'v1.0.0 Beta' NOT NULL,
	"popup_enabled" boolean DEFAULT true NOT NULL,
	"popup_badge" varchar(48) DEFAULT 'App Update' NOT NULL,
	"popup_title" varchar(160) DEFAULT 'DukaanX Latest Update Available' NOT NULL,
	"popup_message" text DEFAULT 'Explore the newest billing, Khata, and subscription updates on our announcements page.' NOT NULL,
	"popup_cta_text" varchar(48) DEFAULT 'View Updates' NOT NULL,
	"updated_by_admin_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "website_announcement_settings_setting_key_unique" UNIQUE("setting_key")
);
--> statement-breakpoint
CREATE TABLE "website_announcements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"badge" varchar(48) DEFAULT 'App Update' NOT NULL,
	"version" varchar(48) DEFAULT '' NOT NULL,
	"title" varchar(200) NOT NULL,
	"summary" text NOT NULL,
	"action_label" varchar(64) DEFAULT '' NOT NULL,
	"action_url" text DEFAULT '' NOT NULL,
	"is_pinned" boolean DEFAULT false NOT NULL,
	"show_in_popup" boolean DEFAULT false NOT NULL,
	"is_published" boolean DEFAULT true NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"published_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by_admin_id" uuid,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "website_announcement_settings" ADD CONSTRAINT "website_announcement_settings_updated_by_admin_id_admin_users_id_fk" FOREIGN KEY ("updated_by_admin_id") REFERENCES "public"."admin_users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "website_announcements" ADD CONSTRAINT "website_announcements_created_by_admin_id_admin_users_id_fk" FOREIGN KEY ("created_by_admin_id") REFERENCES "public"."admin_users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "website_announcements_pub_idx" ON "website_announcements" USING btree ("is_published","is_pinned","sort_order");--> statement-breakpoint
CREATE INDEX "website_announcements_popup_idx" ON "website_announcements" USING btree ("show_in_popup","is_published");