ALTER TABLE "support_tickets" ALTER COLUMN "owner_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "support_tickets" ADD COLUMN "source" varchar(32) DEFAULT 'owner_app' NOT NULL;--> statement-breakpoint
ALTER TABLE "support_tickets" ADD COLUMN "contact_name" varchar(160);--> statement-breakpoint
ALTER TABLE "support_tickets" ADD COLUMN "contact_phone" varchar(32);--> statement-breakpoint
ALTER TABLE "support_tickets" ADD COLUMN "contact_email" varchar(255);--> statement-breakpoint
ALTER TABLE "support_tickets" ADD COLUMN "device_info" varchar(200);--> statement-breakpoint
CREATE INDEX "support_tickets_source_idx" ON "support_tickets" USING btree ("source");