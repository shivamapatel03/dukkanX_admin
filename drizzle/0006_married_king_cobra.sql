CREATE TABLE "shop_bills" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" uuid NOT NULL,
	"client_bill_id" varchar(128) NOT NULL,
	"bill_number" varchar(64) NOT NULL,
	"client_customer_id" varchar(128),
	"customer_name" varchar(160) DEFAULT 'Walk-in Customer' NOT NULL,
	"customer_phone" varchar(30) DEFAULT '' NOT NULL,
	"subtotal_in_paise" integer DEFAULT 0 NOT NULL,
	"discount_in_paise" integer DEFAULT 0 NOT NULL,
	"gst_in_paise" integer DEFAULT 0 NOT NULL,
	"total_in_paise" integer DEFAULT 0 NOT NULL,
	"paid_amount_in_paise" integer DEFAULT 0 NOT NULL,
	"udhaar_amount_in_paise" integer DEFAULT 0 NOT NULL,
	"payment_mode" varchar(32) DEFAULT 'cash' NOT NULL,
	"status" varchar(32) DEFAULT 'paid' NOT NULL,
	"items" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"billed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"client_updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "shop_cloud_snapshots" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" uuid NOT NULL,
	"app_settings" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"device_identifier" varchar(160),
	"app_version" varchar(40),
	"synced_product_count" integer DEFAULT 0 NOT NULL,
	"synced_customer_count" integer DEFAULT 0 NOT NULL,
	"synced_bill_count" integer DEFAULT 0 NOT NULL,
	"synced_udhaar_count" integer DEFAULT 0 NOT NULL,
	"last_synced_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "shop_cloud_snapshots_owner_id_unique" UNIQUE("owner_id")
);
--> statement-breakpoint
CREATE TABLE "shop_customers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" uuid NOT NULL,
	"client_customer_id" varchar(128) NOT NULL,
	"full_name" varchar(160) NOT NULL,
	"phone_number" varchar(30) DEFAULT '' NOT NULL,
	"address" text DEFAULT '' NOT NULL,
	"udhaar_balance_in_paise" integer DEFAULT 0 NOT NULL,
	"credit_limit_in_paise" integer DEFAULT 0 NOT NULL,
	"notes" text DEFAULT '' NOT NULL,
	"client_updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "shop_products" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" uuid NOT NULL,
	"client_product_id" varchar(128) NOT NULL,
	"name" varchar(200) NOT NULL,
	"sku" varchar(80) DEFAULT '' NOT NULL,
	"barcode" varchar(120) DEFAULT '' NOT NULL,
	"category" varchar(100) DEFAULT 'General' NOT NULL,
	"unit" varchar(32) DEFAULT 'pcs' NOT NULL,
	"purchase_price_in_paise" integer DEFAULT 0 NOT NULL,
	"selling_price_in_paise" integer DEFAULT 0 NOT NULL,
	"mrp_in_paise" integer DEFAULT 0 NOT NULL,
	"gst_percent" double precision DEFAULT 0 NOT NULL,
	"stock_quantity" double precision DEFAULT 0 NOT NULL,
	"low_stock_threshold" double precision DEFAULT 5 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"client_updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "shop_udhaar_entries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" uuid NOT NULL,
	"client_entry_id" varchar(128) NOT NULL,
	"client_customer_id" varchar(128) NOT NULL,
	"client_bill_id" varchar(128),
	"entry_type" varchar(24) NOT NULL,
	"amount_in_paise" integer DEFAULT 0 NOT NULL,
	"payment_mode" varchar(32) DEFAULT 'cash' NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"recorded_at" timestamp with time zone DEFAULT now() NOT NULL,
	"client_updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "shops" ADD COLUMN "upi_id" varchar(120);--> statement-breakpoint
ALTER TABLE "shops" ADD COLUMN "shop_timings" varchar(120) DEFAULT '9:00 AM - 9:00 PM' NOT NULL;--> statement-breakpoint
ALTER TABLE "shops" ADD COLUMN "shop_tagline" varchar(240) DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "shop_bills" ADD CONSTRAINT "shop_bills_owner_id_shop_owners_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."shop_owners"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shop_cloud_snapshots" ADD CONSTRAINT "shop_cloud_snapshots_owner_id_shop_owners_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."shop_owners"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shop_customers" ADD CONSTRAINT "shop_customers_owner_id_shop_owners_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."shop_owners"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shop_products" ADD CONSTRAINT "shop_products_owner_id_shop_owners_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."shop_owners"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shop_udhaar_entries" ADD CONSTRAINT "shop_udhaar_entries_owner_id_shop_owners_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."shop_owners"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "shop_bills_owner_client_idx" ON "shop_bills" USING btree ("owner_id","client_bill_id");--> statement-breakpoint
CREATE INDEX "shop_bills_owner_billed_idx" ON "shop_bills" USING btree ("owner_id","billed_at");--> statement-breakpoint
CREATE UNIQUE INDEX "shop_customers_owner_client_idx" ON "shop_customers" USING btree ("owner_id","client_customer_id");--> statement-breakpoint
CREATE INDEX "shop_customers_owner_updated_idx" ON "shop_customers" USING btree ("owner_id","updated_at");--> statement-breakpoint
CREATE UNIQUE INDEX "shop_products_owner_client_idx" ON "shop_products" USING btree ("owner_id","client_product_id");--> statement-breakpoint
CREATE INDEX "shop_products_owner_updated_idx" ON "shop_products" USING btree ("owner_id","updated_at");--> statement-breakpoint
CREATE UNIQUE INDEX "shop_udhaar_owner_client_idx" ON "shop_udhaar_entries" USING btree ("owner_id","client_entry_id");--> statement-breakpoint
CREATE INDEX "shop_udhaar_owner_recorded_idx" ON "shop_udhaar_entries" USING btree ("owner_id","recorded_at");