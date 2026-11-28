CREATE TABLE "admin_email_otps" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"admin_user_id" uuid NOT NULL,
	"email" varchar(255) NOT NULL,
	"otp_hash" text NOT NULL,
	"purpose" varchar(40) DEFAULT 'login' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"max_attempts" integer DEFAULT 5 NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"verified_at" timestamp with time zone,
	"ip_address" varchar(64),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "email_delivery_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"recipient_email" varchar(255) NOT NULL,
	"subject" varchar(240) NOT NULL,
	"purpose" varchar(64) DEFAULT 'transactional' NOT NULL,
	"provider" varchar(48) DEFAULT 'smtp' NOT NULL,
	"status" varchar(32) DEFAULT 'sent' NOT NULL,
	"message_id" varchar(200),
	"error_message" text,
	"admin_user_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "admin_users" ADD COLUMN "email_otp_enabled" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "admin_email_otps" ADD CONSTRAINT "admin_email_otps_admin_user_id_admin_users_id_fk" FOREIGN KEY ("admin_user_id") REFERENCES "public"."admin_users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "email_delivery_logs" ADD CONSTRAINT "email_delivery_logs_admin_user_id_admin_users_id_fk" FOREIGN KEY ("admin_user_id") REFERENCES "public"."admin_users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "admin_email_otps_user_idx" ON "admin_email_otps" USING btree ("admin_user_id","created_at");--> statement-breakpoint
CREATE INDEX "admin_email_otps_email_idx" ON "admin_email_otps" USING btree ("email","created_at");--> statement-breakpoint
CREATE INDEX "email_logs_recipient_idx" ON "email_delivery_logs" USING btree ("recipient_email","created_at");--> statement-breakpoint
CREATE INDEX "email_logs_created_idx" ON "email_delivery_logs" USING btree ("created_at");