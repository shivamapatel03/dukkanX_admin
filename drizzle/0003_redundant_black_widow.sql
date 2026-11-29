CREATE TABLE "promotional_banners" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"title" varchar(160) NOT NULL,
	"subtitle" text DEFAULT '' NOT NULL,
	"badge_text" varchar(48) DEFAULT '' NOT NULL,
	"image_url" text NOT NULL,
	"cta_text" varchar(48) DEFAULT 'Explore' NOT NULL,
	"action_type" varchar(32) DEFAULT 'screen' NOT NULL,
	"target_screen" varchar(64) DEFAULT 'subscription' NOT NULL,
	"action_url" text,
	"coupon_code" varchar(48),
	"placement" varchar(40) DEFAULT 'home_dashboard' NOT NULL,
	"target_audience" varchar(48) DEFAULT 'all_owners' NOT NULL,
	"accent_color" varchar(24) DEFAULT '#A3F45B' NOT NULL,
	"sort_order" integer DEFAULT 1 NOT NULL,
	"start_date" timestamp with time zone DEFAULT now() NOT NULL,
	"expiry_date" timestamp with time zone,
	"is_active" boolean DEFAULT true NOT NULL,
	"impression_count" integer DEFAULT 0 NOT NULL,
	"click_count" integer DEFAULT 0 NOT NULL,
	"created_by_admin_id" uuid,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "promotional_banners" ADD CONSTRAINT "promotional_banners_created_by_admin_id_admin_users_id_fk" FOREIGN KEY ("created_by_admin_id") REFERENCES "public"."admin_users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "banners_active_placement_idx" ON "promotional_banners" USING btree ("is_active","placement","sort_order");--> statement-breakpoint
CREATE INDEX "banners_dates_idx" ON "promotional_banners" USING btree ("start_date","expiry_date");