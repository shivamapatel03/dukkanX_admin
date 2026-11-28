CREATE TYPE "public"."billing_cycle" AS ENUM('monthly', 'yearly', 'trial', 'custom');--> statement-breakpoint
CREATE TYPE "public"."campaign_status" AS ENUM('draft', 'scheduled', 'sending', 'sent', 'cancelled', 'failed');--> statement-breakpoint
CREATE TYPE "public"."delivery_status" AS ENUM('pending', 'sent', 'failed');--> statement-breakpoint
CREATE TYPE "public"."discount_type" AS ENUM('percentage', 'fixed');--> statement-breakpoint
CREATE TYPE "public"."fcm_token_status" AS ENUM('active', 'invalid', 'revoked');--> statement-breakpoint
CREATE TYPE "public"."notification_audience" AS ENUM('individual', 'all_owners', 'active_subscribers', 'expired_subscribers', 'monthly_users', 'yearly_users', 'trial_users', 'inactive_users', 'custom');--> statement-breakpoint
CREATE TYPE "public"."notification_category" AS ENUM('general_announcement', 'subscription_reminder', 'payment_update', 'new_feature', 'promotional_offer', 'important_account_notice');--> statement-breakpoint
CREATE TYPE "public"."owner_account_status" AS ENUM('active', 'suspended', 'pending_verification', 'deactivated');--> statement-breakpoint
CREATE TYPE "public"."payment_status" AS ENUM('successful', 'pending', 'failed', 'refunded');--> statement-breakpoint
CREATE TYPE "public"."reply_sender_type" AS ENUM('owner', 'admin');--> statement-breakpoint
CREATE TYPE "public"."subscription_status" AS ENUM('free_trial', 'active', 'expiring_soon', 'expired', 'cancelled', 'payment_pending');--> statement-breakpoint
CREATE TYPE "public"."ticket_priority" AS ENUM('low', 'medium', 'high', 'urgent');--> statement-breakpoint
CREATE TYPE "public"."ticket_status" AS ENUM('open', 'in_progress', 'resolved', 'closed');--> statement-breakpoint
CREATE TYPE "public"."verification_status" AS ENUM('verified', 'unverified', 'pending');--> statement-breakpoint
CREATE TABLE "admin_activity_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"admin_user_id" uuid,
	"actor_email" varchar(255),
	"action_type" varchar(100) NOT NULL,
	"target_type" varchar(80) NOT NULL,
	"target_id" varchar(128),
	"target_owner_id" uuid,
	"summary" text NOT NULL,
	"details" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"ip_address" varchar(64),
	"user_agent" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "admin_password_resets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"admin_user_id" uuid NOT NULL,
	"token_hash" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"used_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "admin_permissions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"role_id" uuid NOT NULL,
	"permission" varchar(120) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "admin_roles" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" varchar(64) NOT NULL,
	"name" varchar(120) NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"is_system" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "admin_roles_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "admin_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"admin_user_id" uuid NOT NULL,
	"refresh_token_hash" text NOT NULL,
	"ip_address" varchar(64),
	"user_agent" text,
	"expires_at" timestamp with time zone NOT NULL,
	"revoked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "admin_users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" varchar(255) NOT NULL,
	"full_name" varchar(160) NOT NULL,
	"password_hash" text NOT NULL,
	"role_id" uuid NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"mfa_enabled" boolean DEFAULT false NOT NULL,
	"mfa_secret" text,
	"failed_login_attempts" integer DEFAULT 0 NOT NULL,
	"locked_until" timestamp with time zone,
	"last_login_at" timestamp with time zone,
	"last_login_ip" varchar(64),
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "admin_users_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "app_configurations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"config_key" varchar(64) NOT NULL,
	"latest_app_version" varchar(32) DEFAULT '1.0.0' NOT NULL,
	"latest_version_code" integer DEFAULT 1 NOT NULL,
	"min_supported_version" varchar(32) DEFAULT '1.0.0' NOT NULL,
	"min_supported_version_code" integer DEFAULT 1 NOT NULL,
	"force_update" boolean DEFAULT false NOT NULL,
	"update_available" boolean DEFAULT false NOT NULL,
	"update_message" text DEFAULT 'A new version of DukaanX is available with stability improvements.' NOT NULL,
	"maintenance_mode" boolean DEFAULT false NOT NULL,
	"maintenance_notice" text DEFAULT '' NOT NULL,
	"play_store_url" text DEFAULT '' NOT NULL,
	"support_email" varchar(255) DEFAULT 'support@dukaanx.in' NOT NULL,
	"support_phone" varchar(32) DEFAULT '+91 80000 00000' NOT NULL,
	"support_whatsapp" varchar(32) DEFAULT '' NOT NULL,
	"privacy_policy" text DEFAULT 'DukaanX stores retail products, barcodes, bills, customers, and inventory exclusively on your Android device. Central servers store only owner account, shop registration, subscription, payment, device token, and support records.' NOT NULL,
	"terms_and_conditions" text DEFAULT 'DukaanX subscriptions grant access to premium platform services. Expired subscriptions never delete your locally stored retail data.' NOT NULL,
	"notification_defaults" jsonb DEFAULT '{"expiryReminderDaysBefore":[7,3,1],"enablePaymentReceipts":true,"enableSupportAlerts":true}'::jsonb NOT NULL,
	"updated_by_admin_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "app_configurations_config_key_unique" UNIQUE("config_key")
);
--> statement-breakpoint
CREATE TABLE "coupon_redemptions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"coupon_id" uuid NOT NULL,
	"owner_id" uuid NOT NULL,
	"subscription_id" uuid,
	"payment_transaction_id" uuid,
	"discount_applied_in_paise" integer NOT NULL,
	"redeemed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "coupons" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" varchar(48) NOT NULL,
	"title" varchar(160) NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"campaign_type" varchar(60) DEFAULT 'promotional' NOT NULL,
	"discount_type" "discount_type" NOT NULL,
	"discount_value" integer NOT NULL,
	"max_discount_in_paise" integer,
	"eligible_plan_codes" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"usage_limit" integer,
	"used_count" integer DEFAULT 0 NOT NULL,
	"start_date" timestamp with time zone NOT NULL,
	"expiry_date" timestamp with time zone NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_by_admin_id" uuid,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "coupons_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "device_notification_tokens" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"device_id" uuid NOT NULL,
	"owner_id" uuid NOT NULL,
	"fcm_token" text NOT NULL,
	"token_status" "fcm_token_status" DEFAULT 'active' NOT NULL,
	"last_refreshed_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_delivery_error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "notification_campaigns" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"title" varchar(200) NOT NULL,
	"message" text NOT NULL,
	"image_url" text,
	"category" "notification_category" NOT NULL,
	"target_screen" varchar(80) DEFAULT 'dashboard' NOT NULL,
	"audience_type" "notification_audience" NOT NULL,
	"target_owner_ids" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"status" "campaign_status" DEFAULT 'draft' NOT NULL,
	"scheduled_for" timestamp with time zone,
	"sent_at" timestamp with time zone,
	"total_recipients" integer DEFAULT 0 NOT NULL,
	"sent_count" integer DEFAULT 0 NOT NULL,
	"failed_count" integer DEFAULT 0 NOT NULL,
	"created_by_admin_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "notification_recipients" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"campaign_id" uuid NOT NULL,
	"owner_id" uuid NOT NULL,
	"device_id" uuid,
	"delivery_status" "delivery_status" DEFAULT 'pending' NOT NULL,
	"fcm_message_id" varchar(200),
	"error_message" text,
	"is_read" boolean DEFAULT false NOT NULL,
	"read_at" timestamp with time zone,
	"sent_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "otp_verifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"country_code" varchar(10) DEFAULT '+91' NOT NULL,
	"mobile_number" varchar(20) NOT NULL,
	"full_mobile" varchar(30) NOT NULL,
	"otp_hash" text NOT NULL,
	"purpose" varchar(40) DEFAULT 'owner_auth' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"max_attempts" integer DEFAULT 5 NOT NULL,
	"resend_count" integer DEFAULT 0 NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"verified_at" timestamp with time zone,
	"ip_address" varchar(64),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "owner_activity_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" uuid NOT NULL,
	"event_type" varchar(100) NOT NULL,
	"description" text NOT NULL,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"ip_address" varchar(64),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "owner_devices" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" uuid NOT NULL,
	"device_identifier" varchar(160) NOT NULL,
	"device_model" varchar(160) NOT NULL,
	"android_version" varchar(40) NOT NULL,
	"app_version" varchar(40) NOT NULL,
	"app_version_code" integer,
	"registered_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_active_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_sync_at" timestamp with time zone DEFAULT now() NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "owner_internal_notes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" uuid NOT NULL,
	"admin_user_id" uuid NOT NULL,
	"note" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "owner_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" uuid NOT NULL,
	"device_id" uuid,
	"refresh_token_hash" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"revoked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "payment_transactions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"transaction_ref" varchar(64) NOT NULL,
	"owner_id" uuid NOT NULL,
	"subscription_id" uuid,
	"plan_id" uuid NOT NULL,
	"coupon_id" uuid,
	"amount_in_paise" integer NOT NULL,
	"discount_in_paise" integer DEFAULT 0 NOT NULL,
	"currency" varchar(8) DEFAULT 'INR' NOT NULL,
	"payment_method" varchar(64) DEFAULT 'razorpay' NOT NULL,
	"status" "payment_status" DEFAULT 'pending' NOT NULL,
	"razorpay_order_id" varchar(128),
	"razorpay_payment_id" varchar(128),
	"razorpay_signature" text,
	"razorpay_refund_id" varchar(128),
	"idempotency_key" varchar(128),
	"failure_reason" text,
	"paid_at" timestamp with time zone,
	"refunded_at" timestamp with time zone,
	"refund_amount_in_paise" integer,
	"refund_reason" text,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "payment_transactions_transaction_ref_unique" UNIQUE("transaction_ref"),
	CONSTRAINT "payment_transactions_razorpay_order_id_unique" UNIQUE("razorpay_order_id"),
	CONSTRAINT "payment_transactions_razorpay_payment_id_unique" UNIQUE("razorpay_payment_id"),
	CONSTRAINT "payment_transactions_idempotency_key_unique" UNIQUE("idempotency_key")
);
--> statement-breakpoint
CREATE TABLE "payment_webhook_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"provider" varchar(32) DEFAULT 'razorpay' NOT NULL,
	"event_id" varchar(160) NOT NULL,
	"event_type" varchar(100) NOT NULL,
	"signature_valid" boolean NOT NULL,
	"processed" boolean DEFAULT false NOT NULL,
	"processing_error" text,
	"payload" jsonb NOT NULL,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL,
	"processed_at" timestamp with time zone,
	CONSTRAINT "payment_webhook_events_event_id_unique" UNIQUE("event_id")
);
--> statement-breakpoint
CREATE TABLE "shop_owners" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_code" varchar(32) NOT NULL,
	"full_name" varchar(160) DEFAULT '' NOT NULL,
	"country_code" varchar(10) DEFAULT '+91' NOT NULL,
	"mobile_number" varchar(20) NOT NULL,
	"full_mobile" varchar(30) NOT NULL,
	"email" varchar(255),
	"account_status" "owner_account_status" DEFAULT 'active' NOT NULL,
	"verification_status" "verification_status" DEFAULT 'verified' NOT NULL,
	"last_login_at" timestamp with time zone,
	"last_active_at" timestamp with time zone,
	"registered_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "shop_owners_owner_code_unique" UNIQUE("owner_code"),
	CONSTRAINT "shop_owners_full_mobile_unique" UNIQUE("full_mobile")
);
--> statement-breakpoint
CREATE TABLE "shops" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" uuid NOT NULL,
	"shop_name" varchar(200) NOT NULL,
	"shop_type" varchar(100) DEFAULT 'Retail Store' NOT NULL,
	"shop_address" text DEFAULT '' NOT NULL,
	"city" varchar(120) DEFAULT '' NOT NULL,
	"state" varchar(120) DEFAULT '' NOT NULL,
	"pin_code" varchar(16) DEFAULT '' NOT NULL,
	"gstin" varchar(24),
	"contact_number" varchar(30),
	"is_primary" boolean DEFAULT true NOT NULL,
	"deleted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "subscription_plans" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" varchar(48) NOT NULL,
	"name" varchar(120) NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"billing_cycle" "billing_cycle" NOT NULL,
	"duration_days" integer NOT NULL,
	"price_in_paise" integer NOT NULL,
	"currency" varchar(8) DEFAULT 'INR' NOT NULL,
	"trial_days" integer DEFAULT 0 NOT NULL,
	"features" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "subscription_plans_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "subscriptions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" uuid NOT NULL,
	"plan_id" uuid NOT NULL,
	"status" "subscription_status" DEFAULT 'free_trial' NOT NULL,
	"start_date" timestamp with time zone NOT NULL,
	"expiry_date" timestamp with time zone NOT NULL,
	"cancelled_at" timestamp with time zone,
	"cancellation_reason" text,
	"auto_renew" boolean DEFAULT false NOT NULL,
	"amount_in_paise" integer NOT NULL,
	"discount_in_paise" integer DEFAULT 0 NOT NULL,
	"coupon_id" uuid,
	"last_verified_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by_admin_id" uuid,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "support_replies" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"ticket_id" uuid NOT NULL,
	"sender_type" "reply_sender_type" NOT NULL,
	"sender_owner_id" uuid,
	"sender_admin_id" uuid,
	"message" text NOT NULL,
	"is_internal_note" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "support_tickets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"ticket_number" varchar(32) NOT NULL,
	"owner_id" uuid NOT NULL,
	"subject" varchar(240) NOT NULL,
	"message" text NOT NULL,
	"category" varchar(80) DEFAULT 'general' NOT NULL,
	"status" "ticket_status" DEFAULT 'open' NOT NULL,
	"priority" "ticket_priority" DEFAULT 'medium' NOT NULL,
	"assigned_admin_id" uuid,
	"last_reply_at" timestamp with time zone DEFAULT now() NOT NULL,
	"resolved_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "support_tickets_ticket_number_unique" UNIQUE("ticket_number")
);
--> statement-breakpoint
ALTER TABLE "admin_activity_logs" ADD CONSTRAINT "admin_activity_logs_admin_user_id_admin_users_id_fk" FOREIGN KEY ("admin_user_id") REFERENCES "public"."admin_users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "admin_activity_logs" ADD CONSTRAINT "admin_activity_logs_target_owner_id_shop_owners_id_fk" FOREIGN KEY ("target_owner_id") REFERENCES "public"."shop_owners"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "admin_password_resets" ADD CONSTRAINT "admin_password_resets_admin_user_id_admin_users_id_fk" FOREIGN KEY ("admin_user_id") REFERENCES "public"."admin_users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "admin_permissions" ADD CONSTRAINT "admin_permissions_role_id_admin_roles_id_fk" FOREIGN KEY ("role_id") REFERENCES "public"."admin_roles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "admin_sessions" ADD CONSTRAINT "admin_sessions_admin_user_id_admin_users_id_fk" FOREIGN KEY ("admin_user_id") REFERENCES "public"."admin_users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "admin_users" ADD CONSTRAINT "admin_users_role_id_admin_roles_id_fk" FOREIGN KEY ("role_id") REFERENCES "public"."admin_roles"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app_configurations" ADD CONSTRAINT "app_configurations_updated_by_admin_id_admin_users_id_fk" FOREIGN KEY ("updated_by_admin_id") REFERENCES "public"."admin_users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "coupon_redemptions" ADD CONSTRAINT "coupon_redemptions_coupon_id_coupons_id_fk" FOREIGN KEY ("coupon_id") REFERENCES "public"."coupons"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "coupon_redemptions" ADD CONSTRAINT "coupon_redemptions_owner_id_shop_owners_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."shop_owners"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "coupon_redemptions" ADD CONSTRAINT "coupon_redemptions_subscription_id_subscriptions_id_fk" FOREIGN KEY ("subscription_id") REFERENCES "public"."subscriptions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "coupon_redemptions" ADD CONSTRAINT "coupon_redemptions_payment_transaction_id_payment_transactions_id_fk" FOREIGN KEY ("payment_transaction_id") REFERENCES "public"."payment_transactions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "coupons" ADD CONSTRAINT "coupons_created_by_admin_id_admin_users_id_fk" FOREIGN KEY ("created_by_admin_id") REFERENCES "public"."admin_users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "device_notification_tokens" ADD CONSTRAINT "device_notification_tokens_device_id_owner_devices_id_fk" FOREIGN KEY ("device_id") REFERENCES "public"."owner_devices"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "device_notification_tokens" ADD CONSTRAINT "device_notification_tokens_owner_id_shop_owners_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."shop_owners"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification_campaigns" ADD CONSTRAINT "notification_campaigns_created_by_admin_id_admin_users_id_fk" FOREIGN KEY ("created_by_admin_id") REFERENCES "public"."admin_users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification_recipients" ADD CONSTRAINT "notification_recipients_campaign_id_notification_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."notification_campaigns"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification_recipients" ADD CONSTRAINT "notification_recipients_owner_id_shop_owners_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."shop_owners"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification_recipients" ADD CONSTRAINT "notification_recipients_device_id_owner_devices_id_fk" FOREIGN KEY ("device_id") REFERENCES "public"."owner_devices"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "owner_activity_events" ADD CONSTRAINT "owner_activity_events_owner_id_shop_owners_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."shop_owners"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "owner_devices" ADD CONSTRAINT "owner_devices_owner_id_shop_owners_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."shop_owners"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "owner_internal_notes" ADD CONSTRAINT "owner_internal_notes_owner_id_shop_owners_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."shop_owners"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "owner_internal_notes" ADD CONSTRAINT "owner_internal_notes_admin_user_id_admin_users_id_fk" FOREIGN KEY ("admin_user_id") REFERENCES "public"."admin_users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "owner_sessions" ADD CONSTRAINT "owner_sessions_owner_id_shop_owners_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."shop_owners"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "owner_sessions" ADD CONSTRAINT "owner_sessions_device_id_owner_devices_id_fk" FOREIGN KEY ("device_id") REFERENCES "public"."owner_devices"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_transactions" ADD CONSTRAINT "payment_transactions_owner_id_shop_owners_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."shop_owners"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_transactions" ADD CONSTRAINT "payment_transactions_subscription_id_subscriptions_id_fk" FOREIGN KEY ("subscription_id") REFERENCES "public"."subscriptions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_transactions" ADD CONSTRAINT "payment_transactions_plan_id_subscription_plans_id_fk" FOREIGN KEY ("plan_id") REFERENCES "public"."subscription_plans"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_transactions" ADD CONSTRAINT "payment_transactions_coupon_id_coupons_id_fk" FOREIGN KEY ("coupon_id") REFERENCES "public"."coupons"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shops" ADD CONSTRAINT "shops_owner_id_shop_owners_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."shop_owners"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_owner_id_shop_owners_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."shop_owners"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_plan_id_subscription_plans_id_fk" FOREIGN KEY ("plan_id") REFERENCES "public"."subscription_plans"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_coupon_id_coupons_id_fk" FOREIGN KEY ("coupon_id") REFERENCES "public"."coupons"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "subscriptions" ADD CONSTRAINT "subscriptions_created_by_admin_id_admin_users_id_fk" FOREIGN KEY ("created_by_admin_id") REFERENCES "public"."admin_users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "support_replies" ADD CONSTRAINT "support_replies_ticket_id_support_tickets_id_fk" FOREIGN KEY ("ticket_id") REFERENCES "public"."support_tickets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "support_replies" ADD CONSTRAINT "support_replies_sender_owner_id_shop_owners_id_fk" FOREIGN KEY ("sender_owner_id") REFERENCES "public"."shop_owners"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "support_replies" ADD CONSTRAINT "support_replies_sender_admin_id_admin_users_id_fk" FOREIGN KEY ("sender_admin_id") REFERENCES "public"."admin_users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "support_tickets" ADD CONSTRAINT "support_tickets_owner_id_shop_owners_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."shop_owners"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "support_tickets" ADD CONSTRAINT "support_tickets_assigned_admin_id_admin_users_id_fk" FOREIGN KEY ("assigned_admin_id") REFERENCES "public"."admin_users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "admin_logs_admin_idx" ON "admin_activity_logs" USING btree ("admin_user_id");--> statement-breakpoint
CREATE INDEX "admin_logs_action_idx" ON "admin_activity_logs" USING btree ("action_type");--> statement-breakpoint
CREATE INDEX "admin_logs_owner_idx" ON "admin_activity_logs" USING btree ("target_owner_id");--> statement-breakpoint
CREATE INDEX "admin_logs_created_idx" ON "admin_activity_logs" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "admin_pw_resets_user_idx" ON "admin_password_resets" USING btree ("admin_user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "admin_permissions_role_perm_idx" ON "admin_permissions" USING btree ("role_id","permission");--> statement-breakpoint
CREATE INDEX "admin_sessions_user_idx" ON "admin_sessions" USING btree ("admin_user_id");--> statement-breakpoint
CREATE INDEX "admin_sessions_expires_idx" ON "admin_sessions" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "admin_users_role_idx" ON "admin_users" USING btree ("role_id");--> statement-breakpoint
CREATE INDEX "coupon_redemptions_coupon_idx" ON "coupon_redemptions" USING btree ("coupon_id");--> statement-breakpoint
CREATE INDEX "coupon_redemptions_owner_idx" ON "coupon_redemptions" USING btree ("owner_id");--> statement-breakpoint
CREATE INDEX "coupons_active_expiry_idx" ON "coupons" USING btree ("is_active","expiry_date");--> statement-breakpoint
CREATE UNIQUE INDEX "device_tokens_device_idx" ON "device_notification_tokens" USING btree ("device_id");--> statement-breakpoint
CREATE INDEX "device_tokens_owner_status_idx" ON "device_notification_tokens" USING btree ("owner_id","token_status");--> statement-breakpoint
CREATE INDEX "notif_campaigns_status_idx" ON "notification_campaigns" USING btree ("status");--> statement-breakpoint
CREATE INDEX "notif_campaigns_sched_idx" ON "notification_campaigns" USING btree ("scheduled_for");--> statement-breakpoint
CREATE INDEX "notif_recipients_campaign_idx" ON "notification_recipients" USING btree ("campaign_id");--> statement-breakpoint
CREATE INDEX "notif_recipients_owner_read_idx" ON "notification_recipients" USING btree ("owner_id","is_read");--> statement-breakpoint
CREATE INDEX "otp_full_mobile_created_idx" ON "otp_verifications" USING btree ("full_mobile","created_at");--> statement-breakpoint
CREATE INDEX "owner_events_owner_idx" ON "owner_activity_events" USING btree ("owner_id");--> statement-breakpoint
CREATE INDEX "owner_events_created_idx" ON "owner_activity_events" USING btree ("created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "owner_devices_owner_ident_idx" ON "owner_devices" USING btree ("owner_id","device_identifier");--> statement-breakpoint
CREATE INDEX "owner_devices_app_ver_idx" ON "owner_devices" USING btree ("app_version");--> statement-breakpoint
CREATE INDEX "owner_devices_last_active_idx" ON "owner_devices" USING btree ("last_active_at");--> statement-breakpoint
CREATE INDEX "owner_notes_owner_idx" ON "owner_internal_notes" USING btree ("owner_id");--> statement-breakpoint
CREATE INDEX "owner_sessions_owner_idx" ON "owner_sessions" USING btree ("owner_id");--> statement-breakpoint
CREATE INDEX "payments_owner_idx" ON "payment_transactions" USING btree ("owner_id");--> statement-breakpoint
CREATE INDEX "payments_status_idx" ON "payment_transactions" USING btree ("status");--> statement-breakpoint
CREATE INDEX "payments_created_idx" ON "payment_transactions" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "webhook_event_type_idx" ON "payment_webhook_events" USING btree ("event_type");--> statement-breakpoint
CREATE INDEX "shop_owners_status_idx" ON "shop_owners" USING btree ("account_status");--> statement-breakpoint
CREATE INDEX "shop_owners_registered_idx" ON "shop_owners" USING btree ("registered_at");--> statement-breakpoint
CREATE INDEX "shop_owners_last_active_idx" ON "shop_owners" USING btree ("last_active_at");--> statement-breakpoint
CREATE INDEX "shops_owner_idx" ON "shops" USING btree ("owner_id");--> statement-breakpoint
CREATE INDEX "subscriptions_owner_idx" ON "subscriptions" USING btree ("owner_id");--> statement-breakpoint
CREATE INDEX "subscriptions_status_idx" ON "subscriptions" USING btree ("status");--> statement-breakpoint
CREATE INDEX "subscriptions_expiry_idx" ON "subscriptions" USING btree ("expiry_date");--> statement-breakpoint
CREATE INDEX "support_replies_ticket_idx" ON "support_replies" USING btree ("ticket_id");--> statement-breakpoint
CREATE INDEX "support_tickets_owner_idx" ON "support_tickets" USING btree ("owner_id");--> statement-breakpoint
CREATE INDEX "support_tickets_status_idx" ON "support_tickets" USING btree ("status");--> statement-breakpoint
CREATE INDEX "support_tickets_priority_idx" ON "support_tickets" USING btree ("priority");