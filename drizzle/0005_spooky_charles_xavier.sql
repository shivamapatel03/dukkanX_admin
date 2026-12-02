ALTER TABLE "shop_owners" ADD COLUMN "google_sub" varchar(128);--> statement-breakpoint
ALTER TABLE "shop_owners" ADD CONSTRAINT "shop_owners_google_sub_unique" UNIQUE("google_sub");