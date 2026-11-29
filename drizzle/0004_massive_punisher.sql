ALTER TABLE "promotional_banners" ALTER COLUMN "title" SET DEFAULT 'Promotional Banner';--> statement-breakpoint
ALTER TABLE "promotional_banners" ALTER COLUMN "image_url" SET DEFAULT '';--> statement-breakpoint
ALTER TABLE "promotional_banners" ADD COLUMN "banner_type" varchar(24) DEFAULT 'image_only' NOT NULL;--> statement-breakpoint
ALTER TABLE "promotional_banners" ADD COLUMN "theme_preset" varchar(32) DEFAULT 'obsidian' NOT NULL;--> statement-breakpoint
ALTER TABLE "promotional_banners" ADD COLUMN "background_color" varchar(24) DEFAULT '#151515' NOT NULL;--> statement-breakpoint
ALTER TABLE "promotional_banners" ADD COLUMN "title_color" varchar(24) DEFAULT '#FFFFFF' NOT NULL;--> statement-breakpoint
ALTER TABLE "promotional_banners" ADD COLUMN "subtitle_color" varchar(24) DEFAULT '#A5A5A5' NOT NULL;--> statement-breakpoint
ALTER TABLE "promotional_banners" ADD COLUMN "cta_bg_color" varchar(24) DEFAULT '#A3F45B' NOT NULL;--> statement-breakpoint
ALTER TABLE "promotional_banners" ADD COLUMN "cta_text_color" varchar(24) DEFAULT '#050900' NOT NULL;--> statement-breakpoint
ALTER TABLE "promotional_banners" ADD COLUMN "text_align" varchar(16) DEFAULT 'left' NOT NULL;