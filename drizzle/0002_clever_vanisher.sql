ALTER TABLE "otp_verifications" ALTER COLUMN "mobile_number" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "otp_verifications" ALTER COLUMN "full_mobile" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "shop_owners" ALTER COLUMN "mobile_number" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "shop_owners" ALTER COLUMN "full_mobile" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "email_delivery_logs" ADD COLUMN "owner_id" uuid;--> statement-breakpoint
ALTER TABLE "notification_campaigns" ADD COLUMN "channels" varchar(24) DEFAULT 'push' NOT NULL;--> statement-breakpoint
ALTER TABLE "notification_campaigns" ADD COLUMN "target_emails" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "notification_campaigns" ADD COLUMN "target_mobiles" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "notification_campaigns" ADD COLUMN "email_sent_count" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "notification_campaigns" ADD COLUMN "email_failed_count" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "otp_verifications" ADD COLUMN "channel" varchar(16) DEFAULT 'mobile' NOT NULL;--> statement-breakpoint
ALTER TABLE "otp_verifications" ADD COLUMN "email" varchar(255);--> statement-breakpoint
ALTER TABLE "shop_owners" ADD COLUMN "email_verified" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "email_delivery_logs" ADD CONSTRAINT "email_delivery_logs_owner_id_shop_owners_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."shop_owners"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "otp_email_created_idx" ON "otp_verifications" USING btree ("email","created_at");--> statement-breakpoint
ALTER TABLE "shop_owners" ADD CONSTRAINT "shop_owners_email_unique" UNIQUE("email");