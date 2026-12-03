CREATE TABLE "shop_categories" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" uuid NOT NULL,
	"client_category_id" varchar(128) NOT NULL,
	"name" varchar(100) NOT NULL,
	"client_updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "shop_stock_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" uuid NOT NULL,
	"client_log_id" varchar(128) NOT NULL,
	"client_product_id" varchar(128) NOT NULL,
	"product_name" varchar(200) DEFAULT '' NOT NULL,
	"adjustment_type" varchar(32) DEFAULT 'CORRECTION' NOT NULL,
	"quantity_change" double precision DEFAULT 0 NOT NULL,
	"previous_stock" double precision DEFAULT 0 NOT NULL,
	"new_stock" double precision DEFAULT 0 NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"adjusted_at" timestamp with time zone DEFAULT now() NOT NULL,
	"client_updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "shop_cloud_snapshots" ADD COLUMN "synced_category_count" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "shop_cloud_snapshots" ADD COLUMN "synced_stock_log_count" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "shop_customers" ADD COLUMN "total_purchases_in_paise" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "shops" ADD COLUMN "currency_symbol" varchar(12) DEFAULT '₹' NOT NULL;--> statement-breakpoint
ALTER TABLE "shops" ADD COLUMN "is_gst_enabled" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "shops" ADD COLUMN "is_gst_inclusive" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "shop_categories" ADD CONSTRAINT "shop_categories_owner_id_shop_owners_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."shop_owners"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shop_stock_logs" ADD CONSTRAINT "shop_stock_logs_owner_id_shop_owners_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."shop_owners"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "shop_categories_owner_client_idx" ON "shop_categories" USING btree ("owner_id","client_category_id");--> statement-breakpoint
CREATE INDEX "shop_categories_owner_updated_idx" ON "shop_categories" USING btree ("owner_id","updated_at");--> statement-breakpoint
CREATE UNIQUE INDEX "shop_stock_logs_owner_client_idx" ON "shop_stock_logs" USING btree ("owner_id","client_log_id");--> statement-breakpoint
CREATE INDEX "shop_stock_logs_owner_adjusted_idx" ON "shop_stock_logs" USING btree ("owner_id","adjusted_at");