import {
  pgTable,
  pgEnum,
  uuid,
  varchar,
  text,
  boolean,
  integer,
  doublePrecision,
  timestamp,
  jsonb,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";

// ==========================================
// Enums
// ==========================================

export const ownerAccountStatusEnum = pgEnum("owner_account_status", [
  "active",
  "suspended",
  "pending_verification",
  "deactivated",
]);

export const verificationStatusEnum = pgEnum("verification_status", [
  "verified",
  "unverified",
  "pending",
]);

export const billingCycleEnum = pgEnum("billing_cycle", [
  "monthly",
  "yearly",
  "trial",
  "custom",
]);

export const subscriptionStatusEnum = pgEnum("subscription_status", [
  "free_trial",
  "active",
  "expiring_soon",
  "expired",
  "cancelled",
  "payment_pending",
]);

export const paymentStatusEnum = pgEnum("payment_status", [
  "successful",
  "pending",
  "failed",
  "refunded",
]);

export const notificationCategoryEnum = pgEnum("notification_category", [
  "general_announcement",
  "subscription_reminder",
  "payment_update",
  "new_feature",
  "promotional_offer",
  "important_account_notice",
]);

export const notificationAudienceEnum = pgEnum("notification_audience", [
  "individual",
  "all_owners",
  "active_subscribers",
  "expired_subscribers",
  "monthly_users",
  "yearly_users",
  "trial_users",
  "inactive_users",
  "custom",
]);

export const campaignStatusEnum = pgEnum("campaign_status", [
  "draft",
  "scheduled",
  "sending",
  "sent",
  "cancelled",
  "failed",
]);

export const deliveryStatusEnum = pgEnum("delivery_status", [
  "pending",
  "sent",
  "failed",
]);

export const fcmTokenStatusEnum = pgEnum("fcm_token_status", [
  "active",
  "invalid",
  "revoked",
]);

export const ticketStatusEnum = pgEnum("ticket_status", [
  "open",
  "in_progress",
  "resolved",
  "closed",
]);

export const ticketPriorityEnum = pgEnum("ticket_priority", [
  "low",
  "medium",
  "high",
  "urgent",
]);

export const replySenderTypeEnum = pgEnum("reply_sender_type", [
  "owner",
  "admin",
]);

export const discountTypeEnum = pgEnum("discount_type", [
  "percentage",
  "fixed",
]);

// ==========================================
// 1-3. Admin Roles, Permissions & Users
// ==========================================

export const adminRoles = pgTable("admin_roles", {
  id: uuid("id").defaultRandom().primaryKey(),
  slug: varchar("slug", { length: 64 }).notNull().unique(),
  name: varchar("name", { length: 120 }).notNull(),
  description: text("description").notNull().default(""),
  isSystem: boolean("is_system").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const adminPermissions = pgTable(
  "admin_permissions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    roleId: uuid("role_id")
      .notNull()
      .references(() => adminRoles.id, { onDelete: "cascade" }),
    permission: varchar("permission", { length: 120 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("admin_permissions_role_perm_idx").on(
      table.roleId,
      table.permission,
    ),
  ],
);

export const adminUsers = pgTable(
  "admin_users",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    email: varchar("email", { length: 255 }).notNull().unique(),
    fullName: varchar("full_name", { length: 160 }).notNull(),
    passwordHash: text("password_hash").notNull(),
    roleId: uuid("role_id")
      .notNull()
      .references(() => adminRoles.id),
    isActive: boolean("is_active").notNull().default(true),
    mfaEnabled: boolean("mfa_enabled").notNull().default(false),
    emailOtpEnabled: boolean("email_otp_enabled").notNull().default(false),
    mfaSecret: text("mfa_secret"),
    failedLoginAttempts: integer("failed_login_attempts").notNull().default(0),
    lockedUntil: timestamp("locked_until", { withTimezone: true }),
    lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
    lastLoginIp: varchar("last_login_ip", { length: 64 }),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [index("admin_users_role_idx").on(table.roleId)],
);

export const adminSessions = pgTable(
  "admin_sessions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    adminUserId: uuid("admin_user_id")
      .notNull()
      .references(() => adminUsers.id, { onDelete: "cascade" }),
    refreshTokenHash: text("refresh_token_hash").notNull(),
    ipAddress: varchar("ip_address", { length: 64 }),
    userAgent: text("user_agent"),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("admin_sessions_user_idx").on(table.adminUserId),
    index("admin_sessions_expires_idx").on(table.expiresAt),
  ],
);

export const adminPasswordResets = pgTable(
  "admin_password_resets",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    adminUserId: uuid("admin_user_id")
      .notNull()
      .references(() => adminUsers.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    usedAt: timestamp("used_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [index("admin_pw_resets_user_idx").on(table.adminUserId)],
);

export const adminEmailOtps = pgTable(
  "admin_email_otps",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    adminUserId: uuid("admin_user_id")
      .notNull()
      .references(() => adminUsers.id, { onDelete: "cascade" }),
    email: varchar("email", { length: 255 }).notNull(),
    otpHash: text("otp_hash").notNull(),
    purpose: varchar("purpose", { length: 40 }).notNull().default("login"),
    attempts: integer("attempts").notNull().default(0),
    maxAttempts: integer("max_attempts").notNull().default(5),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    verifiedAt: timestamp("verified_at", { withTimezone: true }),
    ipAddress: varchar("ip_address", { length: 64 }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("admin_email_otps_user_idx").on(table.adminUserId, table.createdAt),
    index("admin_email_otps_email_idx").on(table.email, table.createdAt),
  ],
);

export const emailDeliveryLogs = pgTable(
  "email_delivery_logs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    recipientEmail: varchar("recipient_email", { length: 255 }).notNull(),
    subject: varchar("subject", { length: 240 }).notNull(),
    purpose: varchar("purpose", { length: 64 })
      .notNull()
      .default("transactional"),
    provider: varchar("provider", { length: 48 }).notNull().default("smtp"),
    status: varchar("status", { length: 32 }).notNull().default("sent"),
    messageId: varchar("message_id", { length: 200 }),
    errorMessage: text("error_message"),
    adminUserId: uuid("admin_user_id").references(() => adminUsers.id, {
      onDelete: "set null",
    }),
    ownerId: uuid("owner_id").references(() => shopOwners.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("email_logs_recipient_idx").on(table.recipientEmail, table.createdAt),
    index("email_logs_created_idx").on(table.createdAt),
  ],
);

// ==========================================
// 4-6. Shop Owners, Shops, Owner Devices
// (Zero retail products, bills, customers or inventory)
// ==========================================

export const shopOwners = pgTable(
  "shop_owners",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerCode: varchar("owner_code", { length: 32 }).notNull().unique(),
    fullName: varchar("full_name", { length: 160 }).notNull().default(""),
    countryCode: varchar("country_code", { length: 10 })
      .notNull()
      .default("+91"),
    mobileNumber: varchar("mobile_number", { length: 20 }),
    fullMobile: varchar("full_mobile", { length: 30 }).unique(),
    email: varchar("email", { length: 255 }).unique(),
    emailVerified: boolean("email_verified").notNull().default(false),
    googleSub: varchar("google_sub", { length: 128 }).unique(),
    accountStatus: ownerAccountStatusEnum("account_status")
      .notNull()
      .default("active"),
    verificationStatus: verificationStatusEnum("verification_status")
      .notNull()
      .default("verified"),
    lastLoginAt: timestamp("last_login_at", { withTimezone: true }),
    lastActiveAt: timestamp("last_active_at", { withTimezone: true }),
    registeredAt: timestamp("registered_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("shop_owners_status_idx").on(table.accountStatus),
    index("shop_owners_registered_idx").on(table.registeredAt),
    index("shop_owners_last_active_idx").on(table.lastActiveAt),
  ],
);

export const shops = pgTable(
  "shops",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: uuid("owner_id")
      .notNull()
      .references(() => shopOwners.id, { onDelete: "cascade" }),
    shopName: varchar("shop_name", { length: 200 }).notNull(),
    shopType: varchar("shop_type", { length: 100 })
      .notNull()
      .default("Retail Store"),
    shopAddress: text("shop_address").notNull().default(""),
    city: varchar("city", { length: 120 }).notNull().default(""),
    state: varchar("state", { length: 120 }).notNull().default(""),
    pinCode: varchar("pin_code", { length: 16 }).notNull().default(""),
    gstin: varchar("gstin", { length: 24 }),
    contactNumber: varchar("contact_number", { length: 30 }),
    upiId: varchar("upi_id", { length: 120 }),
    shopTimings: varchar("shop_timings", { length: 120 })
      .notNull()
      .default("9:00 AM - 9:00 PM"),
    shopTagline: varchar("shop_tagline", { length: 240 }).notNull().default(""),
    currencySymbol: varchar("currency_symbol", { length: 12 })
      .notNull()
      .default("₹"),
    isGstEnabled: boolean("is_gst_enabled").notNull().default(false),
    isGstInclusive: boolean("is_gst_inclusive").notNull().default(false),
    isPrimary: boolean("is_primary").notNull().default(true),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [index("shops_owner_idx").on(table.ownerId)],
);

export const ownerDevices = pgTable(
  "owner_devices",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: uuid("owner_id")
      .notNull()
      .references(() => shopOwners.id, { onDelete: "cascade" }),
    deviceIdentifier: varchar("device_identifier", { length: 160 }).notNull(),
    deviceModel: varchar("device_model", { length: 160 }).notNull(),
    androidVersion: varchar("android_version", { length: 40 }).notNull(),
    appVersion: varchar("app_version", { length: 40 }).notNull(),
    appVersionCode: integer("app_version_code"),
    registeredAt: timestamp("registered_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    lastActiveAt: timestamp("last_active_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    lastSyncAt: timestamp("last_sync_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    isActive: boolean("is_active").notNull().default(true),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("owner_devices_owner_ident_idx").on(
      table.ownerId,
      table.deviceIdentifier,
    ),
    index("owner_devices_app_ver_idx").on(table.appVersion),
    index("owner_devices_last_active_idx").on(table.lastActiveAt),
  ],
);

export const otpVerifications = pgTable(
  "otp_verifications",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    channel: varchar("channel", { length: 16 }).notNull().default("mobile"),
    countryCode: varchar("country_code", { length: 10 })
      .notNull()
      .default("+91"),
    mobileNumber: varchar("mobile_number", { length: 20 }),
    fullMobile: varchar("full_mobile", { length: 30 }),
    email: varchar("email", { length: 255 }),
    otpHash: text("otp_hash").notNull(),
    purpose: varchar("purpose", { length: 40 }).notNull().default("owner_auth"),
    attempts: integer("attempts").notNull().default(0),
    maxAttempts: integer("max_attempts").notNull().default(5),
    resendCount: integer("resend_count").notNull().default(0),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    verifiedAt: timestamp("verified_at", { withTimezone: true }),
    ipAddress: varchar("ip_address", { length: 64 }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("otp_full_mobile_created_idx").on(table.fullMobile, table.createdAt),
    index("otp_email_created_idx").on(table.email, table.createdAt),
  ],
);

export const ownerSessions = pgTable(
  "owner_sessions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: uuid("owner_id")
      .notNull()
      .references(() => shopOwners.id, { onDelete: "cascade" }),
    deviceId: uuid("device_id").references(() => ownerDevices.id, {
      onDelete: "set null",
    }),
    refreshTokenHash: text("refresh_token_hash").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [index("owner_sessions_owner_idx").on(table.ownerId)],
);

export const ownerInternalNotes = pgTable(
  "owner_internal_notes",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: uuid("owner_id")
      .notNull()
      .references(() => shopOwners.id, { onDelete: "cascade" }),
    adminUserId: uuid("admin_user_id")
      .notNull()
      .references(() => adminUsers.id),
    note: text("note").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [index("owner_notes_owner_idx").on(table.ownerId)],
);

// ==========================================
// 7-10. Plans, Subscriptions, Payments & Webhooks
// ==========================================

export const subscriptionPlans = pgTable("subscription_plans", {
  id: uuid("id").defaultRandom().primaryKey(),
  code: varchar("code", { length: 48 }).notNull().unique(),
  name: varchar("name", { length: 120 }).notNull(),
  description: text("description").notNull().default(""),
  billingCycle: billingCycleEnum("billing_cycle").notNull(),
  durationDays: integer("duration_days").notNull(),
  priceInPaise: integer("price_in_paise").notNull(),
  currency: varchar("currency", { length: 8 }).notNull().default("INR"),
  trialDays: integer("trial_days").notNull().default(0),
  features: jsonb("features").$type<string[]>().notNull().default([]),
  isActive: boolean("is_active").notNull().default(true),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const coupons = pgTable(
  "coupons",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    code: varchar("code", { length: 48 }).notNull().unique(),
    title: varchar("title", { length: 160 }).notNull(),
    description: text("description").notNull().default(""),
    campaignType: varchar("campaign_type", { length: 60 })
      .notNull()
      .default("promotional"),
    discountType: discountTypeEnum("discount_type").notNull(),
    discountValue: integer("discount_value").notNull(),
    maxDiscountInPaise: integer("max_discount_in_paise"),
    eligiblePlanCodes: jsonb("eligible_plan_codes")
      .$type<string[]>()
      .notNull()
      .default([]),
    usageLimit: integer("usage_limit"),
    usedCount: integer("used_count").notNull().default(0),
    startDate: timestamp("start_date", { withTimezone: true }).notNull(),
    expiryDate: timestamp("expiry_date", { withTimezone: true }).notNull(),
    isActive: boolean("is_active").notNull().default(true),
    createdByAdminId: uuid("created_by_admin_id").references(
      () => adminUsers.id,
    ),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("coupons_active_expiry_idx").on(table.isActive, table.expiryDate),
  ],
);

export const subscriptions = pgTable(
  "subscriptions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: uuid("owner_id")
      .notNull()
      .references(() => shopOwners.id, { onDelete: "cascade" }),
    planId: uuid("plan_id")
      .notNull()
      .references(() => subscriptionPlans.id),
    status: subscriptionStatusEnum("status").notNull().default("free_trial"),
    startDate: timestamp("start_date", { withTimezone: true }).notNull(),
    expiryDate: timestamp("expiry_date", { withTimezone: true }).notNull(),
    cancelledAt: timestamp("cancelled_at", { withTimezone: true }),
    cancellationReason: text("cancellation_reason"),
    autoRenew: boolean("auto_renew").notNull().default(false),
    amountInPaise: integer("amount_in_paise").notNull(),
    discountInPaise: integer("discount_in_paise").notNull().default(0),
    couponId: uuid("coupon_id").references(() => coupons.id),
    lastVerifiedAt: timestamp("last_verified_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    createdByAdminId: uuid("created_by_admin_id").references(
      () => adminUsers.id,
    ),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("subscriptions_owner_idx").on(table.ownerId),
    index("subscriptions_status_idx").on(table.status),
    index("subscriptions_expiry_idx").on(table.expiryDate),
  ],
);

export const paymentTransactions = pgTable(
  "payment_transactions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    transactionRef: varchar("transaction_ref", { length: 64 })
      .notNull()
      .unique(),
    ownerId: uuid("owner_id")
      .notNull()
      .references(() => shopOwners.id, { onDelete: "cascade" }),
    subscriptionId: uuid("subscription_id").references(() => subscriptions.id),
    planId: uuid("plan_id")
      .notNull()
      .references(() => subscriptionPlans.id),
    couponId: uuid("coupon_id").references(() => coupons.id),
    amountInPaise: integer("amount_in_paise").notNull(),
    discountInPaise: integer("discount_in_paise").notNull().default(0),
    currency: varchar("currency", { length: 8 }).notNull().default("INR"),
    paymentMethod: varchar("payment_method", { length: 64 })
      .notNull()
      .default("razorpay"),
    status: paymentStatusEnum("status").notNull().default("pending"),
    razorpayOrderId: varchar("razorpay_order_id", { length: 128 }).unique(),
    razorpayPaymentId: varchar("razorpay_payment_id", { length: 128 }).unique(),
    razorpaySignature: text("razorpay_signature"),
    razorpayRefundId: varchar("razorpay_refund_id", { length: 128 }),
    idempotencyKey: varchar("idempotency_key", { length: 128 }).unique(),
    failureReason: text("failure_reason"),
    paidAt: timestamp("paid_at", { withTimezone: true }),
    refundedAt: timestamp("refunded_at", { withTimezone: true }),
    refundAmountInPaise: integer("refund_amount_in_paise"),
    refundReason: text("refund_reason"),
    metadata: jsonb("metadata")
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("payments_owner_idx").on(table.ownerId),
    index("payments_status_idx").on(table.status),
    index("payments_created_idx").on(table.createdAt),
  ],
);

export const paymentWebhookEvents = pgTable(
  "payment_webhook_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    provider: varchar("provider", { length: 32 }).notNull().default("razorpay"),
    eventId: varchar("event_id", { length: 160 }).notNull().unique(),
    eventType: varchar("event_type", { length: 100 }).notNull(),
    signatureValid: boolean("signature_valid").notNull(),
    processed: boolean("processed").notNull().default(false),
    processingError: text("processing_error"),
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull(),
    receivedAt: timestamp("received_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    processedAt: timestamp("processed_at", { withTimezone: true }),
  },
  (table) => [index("webhook_event_type_idx").on(table.eventType)],
);

export const couponRedemptions = pgTable(
  "coupon_redemptions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    couponId: uuid("coupon_id")
      .notNull()
      .references(() => coupons.id, { onDelete: "cascade" }),
    ownerId: uuid("owner_id")
      .notNull()
      .references(() => shopOwners.id, { onDelete: "cascade" }),
    subscriptionId: uuid("subscription_id").references(() => subscriptions.id),
    paymentTransactionId: uuid("payment_transaction_id").references(
      () => paymentTransactions.id,
    ),
    discountAppliedInPaise: integer("discount_applied_in_paise").notNull(),
    redeemedAt: timestamp("redeemed_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("coupon_redemptions_coupon_idx").on(table.couponId),
    index("coupon_redemptions_owner_idx").on(table.ownerId),
  ],
);

// ==========================================
// 11-13. Notifications & FCM Tokens
// ==========================================

export const notificationCampaigns = pgTable(
  "notification_campaigns",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    title: varchar("title", { length: 200 }).notNull(),
    message: text("message").notNull(),
    imageUrl: text("image_url"),
    category: notificationCategoryEnum("category").notNull(),
    targetScreen: varchar("target_screen", { length: 80 })
      .notNull()
      .default("dashboard"),
    audienceType: notificationAudienceEnum("audience_type").notNull(),
    channels: varchar("channels", { length: 24 }).notNull().default("push"),
    targetOwnerIds: jsonb("target_owner_ids")
      .$type<string[]>()
      .notNull()
      .default([]),
    targetEmails: jsonb("target_emails")
      .$type<string[]>()
      .notNull()
      .default([]),
    targetMobiles: jsonb("target_mobiles")
      .$type<string[]>()
      .notNull()
      .default([]),
    status: campaignStatusEnum("status").notNull().default("draft"),
    scheduledFor: timestamp("scheduled_for", { withTimezone: true }),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    totalRecipients: integer("total_recipients").notNull().default(0),
    sentCount: integer("sent_count").notNull().default(0),
    failedCount: integer("failed_count").notNull().default(0),
    emailSentCount: integer("email_sent_count").notNull().default(0),
    emailFailedCount: integer("email_failed_count").notNull().default(0),
    createdByAdminId: uuid("created_by_admin_id").references(
      () => adminUsers.id,
    ),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("notif_campaigns_status_idx").on(table.status),
    index("notif_campaigns_sched_idx").on(table.scheduledFor),
  ],
);

export const notificationRecipients = pgTable(
  "notification_recipients",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    campaignId: uuid("campaign_id")
      .notNull()
      .references(() => notificationCampaigns.id, { onDelete: "cascade" }),
    ownerId: uuid("owner_id")
      .notNull()
      .references(() => shopOwners.id, { onDelete: "cascade" }),
    deviceId: uuid("device_id").references(() => ownerDevices.id, {
      onDelete: "set null",
    }),
    deliveryStatus: deliveryStatusEnum("delivery_status")
      .notNull()
      .default("pending"),
    fcmMessageId: varchar("fcm_message_id", { length: 200 }),
    errorMessage: text("error_message"),
    isRead: boolean("is_read").notNull().default(false),
    readAt: timestamp("read_at", { withTimezone: true }),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("notif_recipients_campaign_idx").on(table.campaignId),
    index("notif_recipients_owner_read_idx").on(table.ownerId, table.isRead),
  ],
);

export const deviceNotificationTokens = pgTable(
  "device_notification_tokens",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    deviceId: uuid("device_id")
      .notNull()
      .references(() => ownerDevices.id, { onDelete: "cascade" }),
    ownerId: uuid("owner_id")
      .notNull()
      .references(() => shopOwners.id, { onDelete: "cascade" }),
    fcmToken: text("fcm_token").notNull(),
    tokenStatus: fcmTokenStatusEnum("token_status").notNull().default("active"),
    lastRefreshedAt: timestamp("last_refreshed_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    lastDeliveryError: text("last_delivery_error"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("device_tokens_device_idx").on(table.deviceId),
    index("device_tokens_owner_status_idx").on(
      table.ownerId,
      table.tokenStatus,
    ),
  ],
);

// ==========================================
// 14-15. Support Tickets & Replies
// ==========================================

export const supportTickets = pgTable(
  "support_tickets",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ticketNumber: varchar("ticket_number", { length: 32 }).notNull().unique(),
    ownerId: uuid("owner_id").references(() => shopOwners.id, {
      onDelete: "cascade",
    }),
    source: varchar("source", { length: 32 }).notNull().default("owner_app"),
    contactName: varchar("contact_name", { length: 160 }),
    contactPhone: varchar("contact_phone", { length: 32 }),
    contactEmail: varchar("contact_email", { length: 255 }),
    deviceInfo: varchar("device_info", { length: 200 }),
    subject: varchar("subject", { length: 240 }).notNull(),
    message: text("message").notNull(),
    category: varchar("category", { length: 80 }).notNull().default("general"),
    status: ticketStatusEnum("status").notNull().default("open"),
    priority: ticketPriorityEnum("priority").notNull().default("medium"),
    assignedAdminId: uuid("assigned_admin_id").references(() => adminUsers.id),
    lastReplyAt: timestamp("last_reply_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("support_tickets_owner_idx").on(table.ownerId),
    index("support_tickets_status_idx").on(table.status),
    index("support_tickets_priority_idx").on(table.priority),
    index("support_tickets_source_idx").on(table.source),
  ],
);

export const supportReplies = pgTable(
  "support_replies",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ticketId: uuid("ticket_id")
      .notNull()
      .references(() => supportTickets.id, { onDelete: "cascade" }),
    senderType: replySenderTypeEnum("sender_type").notNull(),
    senderOwnerId: uuid("sender_owner_id").references(() => shopOwners.id),
    senderAdminId: uuid("sender_admin_id").references(() => adminUsers.id),
    message: text("message").notNull(),
    isInternalNote: boolean("is_internal_note").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [index("support_replies_ticket_idx").on(table.ticketId)],
);

// ==========================================
// 18-20. Activity Logs, Owner Events & App Config
// ==========================================

export const adminActivityLogs = pgTable(
  "admin_activity_logs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    adminUserId: uuid("admin_user_id").references(() => adminUsers.id),
    actorEmail: varchar("actor_email", { length: 255 }),
    actionType: varchar("action_type", { length: 100 }).notNull(),
    targetType: varchar("target_type", { length: 80 }).notNull(),
    targetId: varchar("target_id", { length: 128 }),
    targetOwnerId: uuid("target_owner_id").references(() => shopOwners.id),
    summary: text("summary").notNull(),
    details: jsonb("details")
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    ipAddress: varchar("ip_address", { length: 64 }),
    userAgent: text("user_agent"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("admin_logs_admin_idx").on(table.adminUserId),
    index("admin_logs_action_idx").on(table.actionType),
    index("admin_logs_owner_idx").on(table.targetOwnerId),
    index("admin_logs_created_idx").on(table.createdAt),
  ],
);

export const ownerActivityEvents = pgTable(
  "owner_activity_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: uuid("owner_id")
      .notNull()
      .references(() => shopOwners.id, { onDelete: "cascade" }),
    eventType: varchar("event_type", { length: 100 }).notNull(),
    description: text("description").notNull(),
    metadata: jsonb("metadata")
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    ipAddress: varchar("ip_address", { length: 64 }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("owner_events_owner_idx").on(table.ownerId),
    index("owner_events_created_idx").on(table.createdAt),
  ],
);

export const appConfigurations = pgTable("app_configurations", {
  id: uuid("id").defaultRandom().primaryKey(),
  configKey: varchar("config_key", { length: 64 }).notNull().unique(),
  latestAppVersion: varchar("latest_app_version", { length: 32 })
    .notNull()
    .default("1.0.0"),
  latestVersionCode: integer("latest_version_code").notNull().default(1),
  minSupportedVersion: varchar("min_supported_version", { length: 32 })
    .notNull()
    .default("1.0.0"),
  minSupportedVersionCode: integer("min_supported_version_code")
    .notNull()
    .default(1),
  forceUpdate: boolean("force_update").notNull().default(false),
  updateAvailable: boolean("update_available").notNull().default(false),
  updateMessage: text("update_message")
    .notNull()
    .default(
      "A new version of DukaanX is available with stability improvements.",
    ),
  maintenanceMode: boolean("maintenance_mode").notNull().default(false),
  maintenanceNotice: text("maintenance_notice").notNull().default(""),
  playStoreUrl: text("play_store_url").notNull().default(""),
  supportEmail: varchar("support_email", { length: 255 })
    .notNull()
    .default("support@dukaanx.in"),
  supportPhone: varchar("support_phone", { length: 32 })
    .notNull()
    .default("+91 80000 00000"),
  supportWhatsapp: varchar("support_whatsapp", { length: 32 })
    .notNull()
    .default(""),
  privacyPolicy: text("privacy_policy")
    .notNull()
    .default(
      "DukaanX stores retail products, barcodes, bills, customers, and inventory exclusively on your Android device. Central servers store only owner account, shop registration, subscription, payment, device token, and support records.",
    ),
  termsAndConditions: text("terms_and_conditions")
    .notNull()
    .default(
      "DukaanX subscriptions grant access to premium platform services. Expired subscriptions never delete your locally stored retail data.",
    ),
  notificationDefaults: jsonb("notification_defaults")
    .$type<{
      expiryReminderDaysBefore: number[];
      enablePaymentReceipts: boolean;
      enableSupportAlerts: boolean;
    }>()
    .notNull()
    .default({
      expiryReminderDaysBefore: [7, 3, 1],
      enablePaymentReceipts: true,
      enableSupportAlerts: true,
    }),
  updatedByAdminId: uuid("updated_by_admin_id").references(() => adminUsers.id),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

// ==========================================
// 16. Promotional Dashboard Banners (Android App)
// ==========================================

export const promotionalBanners = pgTable(
  "promotional_banners",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    bannerType: varchar("banner_type", { length: 24 })
      .notNull()
      .default("image_only"),
    title: varchar("title", { length: 160 })
      .notNull()
      .default("Promotional Banner"),
    subtitle: text("subtitle").notNull().default(""),
    badgeText: varchar("badge_text", { length: 48 }).notNull().default(""),
    imageUrl: text("image_url").notNull().default(""),
    ctaText: varchar("cta_text", { length: 48 }).notNull().default("Explore"),
    actionType: varchar("action_type", { length: 32 })
      .notNull()
      .default("screen"),
    targetScreen: varchar("target_screen", { length: 64 })
      .notNull()
      .default("subscription"),
    actionUrl: text("action_url"),
    couponCode: varchar("coupon_code", { length: 48 }),
    placement: varchar("placement", { length: 40 })
      .notNull()
      .default("home_dashboard"),
    targetAudience: varchar("target_audience", { length: 48 })
      .notNull()
      .default("all_owners"),
    themePreset: varchar("theme_preset", { length: 32 })
      .notNull()
      .default("obsidian"),
    backgroundColor: varchar("background_color", { length: 24 })
      .notNull()
      .default("#151515"),
    accentColor: varchar("accent_color", { length: 24 })
      .notNull()
      .default("#A3F45B"),
    titleColor: varchar("title_color", { length: 24 })
      .notNull()
      .default("#FFFFFF"),
    subtitleColor: varchar("subtitle_color", { length: 24 })
      .notNull()
      .default("#A5A5A5"),
    ctaBgColor: varchar("cta_bg_color", { length: 24 })
      .notNull()
      .default("#A3F45B"),
    ctaTextColor: varchar("cta_text_color", { length: 24 })
      .notNull()
      .default("#050900"),
    textAlign: varchar("text_align", { length: 16 }).notNull().default("left"),
    sortOrder: integer("sort_order").notNull().default(1),
    startDate: timestamp("start_date", { withTimezone: true })
      .defaultNow()
      .notNull(),
    expiryDate: timestamp("expiry_date", { withTimezone: true }),
    isActive: boolean("is_active").notNull().default(true),
    impressionCount: integer("impression_count").notNull().default(0),
    clickCount: integer("click_count").notNull().default(0),
    createdByAdminId: uuid("created_by_admin_id").references(
      () => adminUsers.id,
    ),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("banners_active_placement_idx").on(
      table.isActive,
      table.placement,
      table.sortOrder,
    ),
    index("banners_dates_idx").on(table.startDate, table.expiryDate),
  ],
);

// ==========================================
// 16B. Public Website (dukkanweb) Announcements & App Updates
// ==========================================

export const websiteAnnouncementSettings = pgTable(
  "website_announcement_settings",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    settingKey: varchar("setting_key", { length: 64 }).notNull().unique(),
    pageTitle: varchar("page_title", { length: 160 })
      .notNull()
      .default("DukaanX App Updates & Announcements"),
    pageSubtitle: text("page_subtitle")
      .notNull()
      .default(
        "Follow the latest DukaanX app builds, feature drops, and release announcements directly from the team.",
      ),
    testAppCtaLabel: varchar("test_app_cta_label", { length: 64 })
      .notNull()
      .default("Download Test Build"),
    testAppUrl: text("test_app_url").notNull().default(""),
    testBuildVersion: varchar("test_build_version", { length: 64 })
      .notNull()
      .default("v1.0.0 Beta"),
    popupEnabled: boolean("popup_enabled").notNull().default(true),
    popupBadge: varchar("popup_badge", { length: 48 })
      .notNull()
      .default("App Update"),
    popupTitle: varchar("popup_title", { length: 160 })
      .notNull()
      .default("DukaanX Latest Update Available"),
    popupMessage: text("popup_message")
      .notNull()
      .default("Explore the newest billing, Khata, and subscription updates on our announcements page."),
    popupCtaText: varchar("popup_cta_text", { length: 48 })
      .notNull()
      .default("View Updates"),
    updatedByAdminId: uuid("updated_by_admin_id").references(() => adminUsers.id),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
);

export const websiteAnnouncements = pgTable(
  "website_announcements",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    badge: varchar("badge", { length: 48 }).notNull().default("App Update"),
    version: varchar("version", { length: 48 }).notNull().default(""),
    title: varchar("title", { length: 200 }).notNull(),
    summary: text("summary").notNull(),
    actionLabel: varchar("action_label", { length: 64 }).notNull().default(""),
    actionUrl: text("action_url").notNull().default(""),
    isPinned: boolean("is_pinned").notNull().default(false),
    showInPopup: boolean("show_in_popup").notNull().default(false),
    isPublished: boolean("is_published").notNull().default(true),
    sortOrder: integer("sort_order").notNull().default(0),
    publishedAt: timestamp("published_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    createdByAdminId: uuid("created_by_admin_id").references(() => adminUsers.id),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("website_announcements_pub_idx").on(
      table.isPublished,
      table.isPinned,
      table.sortOrder,
    ),
    index("website_announcements_popup_idx").on(table.showInPopup, table.isPublished),
  ],
);

// ==========================================
// 17-21. Synced Retail POS & Cloud Snapshot Tables
// ==========================================

export const shopProducts = pgTable(
  "shop_products",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: uuid("owner_id")
      .notNull()
      .references(() => shopOwners.id, { onDelete: "cascade" }),
    clientProductId: varchar("client_product_id", { length: 128 }).notNull(),
    name: varchar("name", { length: 200 }).notNull(),
    sku: varchar("sku", { length: 80 }).notNull().default(""),
    barcode: varchar("barcode", { length: 120 }).notNull().default(""),
    category: varchar("category", { length: 100 }).notNull().default("General"),
    unit: varchar("unit", { length: 32 }).notNull().default("pcs"),
    purchasePriceInPaise: integer("purchase_price_in_paise")
      .notNull()
      .default(0),
    sellingPriceInPaise: integer("selling_price_in_paise").notNull().default(0),
    mrpInPaise: integer("mrp_in_paise").notNull().default(0),
    gstPercent: doublePrecision("gst_percent").notNull().default(0),
    stockQuantity: doublePrecision("stock_quantity").notNull().default(0),
    lowStockThreshold: doublePrecision("low_stock_threshold")
      .notNull()
      .default(5),
    isActive: boolean("is_active").notNull().default(true),
    clientUpdatedAt: timestamp("client_updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("shop_products_owner_client_idx").on(
      table.ownerId,
      table.clientProductId,
    ),
    index("shop_products_owner_updated_idx").on(table.ownerId, table.updatedAt),
  ],
);

export const shopCustomers = pgTable(
  "shop_customers",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: uuid("owner_id")
      .notNull()
      .references(() => shopOwners.id, { onDelete: "cascade" }),
    clientCustomerId: varchar("client_customer_id", { length: 128 }).notNull(),
    fullName: varchar("full_name", { length: 160 }).notNull(),
    phoneNumber: varchar("phone_number", { length: 30 }).notNull().default(""),
    address: text("address").notNull().default(""),
    totalPurchasesInPaise: integer("total_purchases_in_paise")
      .notNull()
      .default(0),
    udhaarBalanceInPaise: integer("udhaar_balance_in_paise")
      .notNull()
      .default(0),
    creditLimitInPaise: integer("credit_limit_in_paise").notNull().default(0),
    notes: text("notes").notNull().default(""),
    clientUpdatedAt: timestamp("client_updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("shop_customers_owner_client_idx").on(
      table.ownerId,
      table.clientCustomerId,
    ),
    index("shop_customers_owner_updated_idx").on(
      table.ownerId,
      table.updatedAt,
    ),
  ],
);

export const shopBills = pgTable(
  "shop_bills",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: uuid("owner_id")
      .notNull()
      .references(() => shopOwners.id, { onDelete: "cascade" }),
    clientBillId: varchar("client_bill_id", { length: 128 }).notNull(),
    billNumber: varchar("bill_number", { length: 64 }).notNull(),
    clientCustomerId: varchar("client_customer_id", { length: 128 }),
    customerName: varchar("customer_name", { length: 160 })
      .notNull()
      .default("Walk-in Customer"),
    customerPhone: varchar("customer_phone", { length: 30 })
      .notNull()
      .default(""),
    subtotalInPaise: integer("subtotal_in_paise").notNull().default(0),
    discountInPaise: integer("discount_in_paise").notNull().default(0),
    gstInPaise: integer("gst_in_paise").notNull().default(0),
    totalInPaise: integer("total_in_paise").notNull().default(0),
    paidAmountInPaise: integer("paid_amount_in_paise").notNull().default(0),
    udhaarAmountInPaise: integer("udhaar_amount_in_paise").notNull().default(0),
    paymentMode: varchar("payment_mode", { length: 32 })
      .notNull()
      .default("cash"),
    status: varchar("status", { length: 32 }).notNull().default("paid"),
    items: jsonb("items")
      .$type<
        {
          clientProductId?: string;
          name: string;
          quantity: number;
          unit?: string;
          unitPriceInPaise: number;
          discountInPaise?: number;
          gstPercent?: number;
          totalInPaise: number;
        }[]
      >()
      .notNull()
      .default([]),
    billedAt: timestamp("billed_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    clientUpdatedAt: timestamp("client_updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("shop_bills_owner_client_idx").on(
      table.ownerId,
      table.clientBillId,
    ),
    index("shop_bills_owner_billed_idx").on(table.ownerId, table.billedAt),
  ],
);

export const shopUdhaarEntries = pgTable(
  "shop_udhaar_entries",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: uuid("owner_id")
      .notNull()
      .references(() => shopOwners.id, { onDelete: "cascade" }),
    clientEntryId: varchar("client_entry_id", { length: 128 }).notNull(),
    clientCustomerId: varchar("client_customer_id", { length: 128 }).notNull(),
    clientBillId: varchar("client_bill_id", { length: 128 }),
    entryType: varchar("entry_type", { length: 24 }).notNull(),
    amountInPaise: integer("amount_in_paise").notNull().default(0),
    paymentMode: varchar("payment_mode", { length: 32 })
      .notNull()
      .default("cash"),
    note: text("note").notNull().default(""),
    recordedAt: timestamp("recorded_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    clientUpdatedAt: timestamp("client_updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("shop_udhaar_owner_client_idx").on(
      table.ownerId,
      table.clientEntryId,
    ),
    index("shop_udhaar_owner_recorded_idx").on(table.ownerId, table.recordedAt),
  ],
);

export const shopCategories = pgTable(
  "shop_categories",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: uuid("owner_id")
      .notNull()
      .references(() => shopOwners.id, { onDelete: "cascade" }),
    clientCategoryId: varchar("client_category_id", { length: 128 }).notNull(),
    name: varchar("name", { length: 100 }).notNull(),
    clientUpdatedAt: timestamp("client_updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("shop_categories_owner_client_idx").on(
      table.ownerId,
      table.clientCategoryId,
    ),
    index("shop_categories_owner_updated_idx").on(
      table.ownerId,
      table.updatedAt,
    ),
  ],
);
`1`;

export const shopStockLogs = pgTable(
  "shop_stock_logs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerId: uuid("owner_id")
      .notNull()
      .references(() => shopOwners.id, { onDelete: "cascade" }),
    clientLogId: varchar("client_log_id", { length: 128 }).notNull(),
    clientProductId: varchar("client_product_id", { length: 128 }).notNull(),
    productName: varchar("product_name", { length: 200 }).notNull().default(""),
    adjustmentType: varchar("adjustment_type", { length: 32 })
      .notNull()
      .default("CORRECTION"),
    quantityChange: doublePrecision("quantity_change").notNull().default(0),
    previousStock: doublePrecision("previous_stock").notNull().default(0),
    newStock: doublePrecision("new_stock").notNull().default(0),
    note: text("note").notNull().default(""),
    adjustedAt: timestamp("adjusted_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    clientUpdatedAt: timestamp("client_updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("shop_stock_logs_owner_client_idx").on(
      table.ownerId,
      table.clientLogId,
    ),
    index("shop_stock_logs_owner_adjusted_idx").on(
      table.ownerId,
      table.adjustedAt,
    ),
  ],
);

export const shopCloudSnapshots = pgTable("shop_cloud_snapshots", {
  id: uuid("id").defaultRandom().primaryKey(),
  ownerId: uuid("owner_id")
    .notNull()
    .references(() => shopOwners.id, { onDelete: "cascade" })
    .unique(),
  appSettings: jsonb("app_settings")
    .$type<Record<string, unknown>>()
    .notNull()
    .default({}),
  deviceIdentifier: varchar("device_identifier", { length: 160 }),
  appVersion: varchar("app_version", { length: 40 }),
  syncedCategoryCount: integer("synced_category_count").notNull().default(0),
  syncedProductCount: integer("synced_product_count").notNull().default(0),
  syncedCustomerCount: integer("synced_customer_count").notNull().default(0),
  syncedBillCount: integer("synced_bill_count").notNull().default(0),
  syncedUdhaarCount: integer("synced_udhaar_count").notNull().default(0),
  syncedStockLogCount: integer("synced_stock_log_count").notNull().default(0),
  lastSyncedAt: timestamp("last_synced_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

// ==========================================
// Drizzle Relations
// ==========================================

export const adminRolesRelations = relations(adminRoles, ({ many }) => ({
  permissions: many(adminPermissions),
  users: many(adminUsers),
}));

export const adminPermissionsRelations = relations(
  adminPermissions,
  ({ one }) => ({
    role: one(adminRoles, {
      fields: [adminPermissions.roleId],
      references: [adminRoles.id],
    }),
  }),
);

export const adminUsersRelations = relations(adminUsers, ({ one }) => ({
  role: one(adminRoles, {
    fields: [adminUsers.roleId],
    references: [adminRoles.id],
  }),
}));

export const shopOwnersRelations = relations(shopOwners, ({ many }) => ({
  shops: many(shops),
  devices: many(ownerDevices),
  subscriptions: many(subscriptions),
  payments: many(paymentTransactions),
  tickets: many(supportTickets),
  activityEvents: many(ownerActivityEvents),
  notes: many(ownerInternalNotes),
}));

export const shopsRelations = relations(shops, ({ one }) => ({
  owner: one(shopOwners, {
    fields: [shops.ownerId],
    references: [shopOwners.id],
  }),
}));

export const ownerDevicesRelations = relations(ownerDevices, ({ one }) => ({
  owner: one(shopOwners, {
    fields: [ownerDevices.ownerId],
    references: [shopOwners.id],
  }),
  token: one(deviceNotificationTokens, {
    fields: [ownerDevices.id],
    references: [deviceNotificationTokens.deviceId],
  }),
}));

export const subscriptionsRelations = relations(subscriptions, ({ one }) => ({
  owner: one(shopOwners, {
    fields: [subscriptions.ownerId],
    references: [shopOwners.id],
  }),
  plan: one(subscriptionPlans, {
    fields: [subscriptions.planId],
    references: [subscriptionPlans.id],
  }),
  coupon: one(coupons, {
    fields: [subscriptions.couponId],
    references: [coupons.id],
  }),
}));

export const paymentTransactionsRelations = relations(
  paymentTransactions,
  ({ one }) => ({
    owner: one(shopOwners, {
      fields: [paymentTransactions.ownerId],
      references: [shopOwners.id],
    }),
    subscription: one(subscriptions, {
      fields: [paymentTransactions.subscriptionId],
      references: [subscriptions.id],
    }),
    plan: one(subscriptionPlans, {
      fields: [paymentTransactions.planId],
      references: [subscriptionPlans.id],
    }),
  }),
);

export const supportTicketsRelations = relations(
  supportTickets,
  ({ one, many }) => ({
    owner: one(shopOwners, {
      fields: [supportTickets.ownerId],
      references: [shopOwners.id],
    }),
    replies: many(supportReplies),
  }),
);

export const supportRepliesRelations = relations(supportReplies, ({ one }) => ({
  ticket: one(supportTickets, {
    fields: [supportReplies.ticketId],
    references: [supportTickets.id],
  }),
}));
