import { z } from "zod";

// ==========================================
// Admin Authentication Schemas
// ==========================================

export const adminLoginSchema = z.object({
  email: z.string().email().max(255),
  password: z.string().min(6).max(200),
});

export const adminMfaVerifySchema = z.object({
  mfaToken: z.string().min(10),
  code: z.string().regex(/^\d{6}$/, "6-digit TOTP code required"),
});

export const adminMfaEnableSchema = z.object({
  secret: z.string().min(16),
  code: z.string().regex(/^\d{6}$/, "6-digit TOTP code required"),
});

export const adminForgotPasswordSchema = z.object({
  email: z.string().email().max(255),
});

export const adminResetPasswordSchema = z.object({
  token: z.string().min(20),
  newPassword: z.string().min(8).max(200),
});

export const adminChangePasswordSchema = z.object({
  currentPassword: z.string().min(6),
  newPassword: z.string().min(8).max(200),
});

export const adminSendEmailOtpSchema = z.object({
  email: z.string().email().max(255),
  purpose: z.enum(["login", "mfa_2fa", "reset_password", "enable_2fa"]).default("login"),
});

export const adminVerifyEmailOtpSchema = z.object({
  email: z.string().email().max(255).optional(),
  mfaToken: z.string().min(10).optional(),
  code: z.string().regex(/^\d{6}$/, "6-digit Email OTP code required"),
  purpose: z.enum(["login", "mfa_2fa", "reset_password"]).default("login"),
});

export const adminToggleEmailOtpSchema = z.object({
  enabled: z.boolean(),
});

export const adminTestEmailSchema = z.object({
  to: z.string().email().max(255),
});

// ==========================================
// Admin Owners & Shops
// ==========================================

export const adminUpdateOwnerSchema = z.object({
  fullName: z.string().min(1).max(160).optional(),
  email: z.string().email().max(255).nullable().optional(),
  verificationStatus: z.enum(["verified", "unverified", "pending"]).optional(),
  shop: z
    .object({
      shopName: z.string().min(1).max(200).optional(),
      shopType: z.string().min(1).max(100).optional(),
      shopAddress: z.string().max(500).optional(),
      city: z.string().max(120).optional(),
      state: z.string().max(120).optional(),
      pinCode: z.string().max(16).optional(),
      gstin: z.string().max(24).nullable().optional(),
      contactNumber: z.string().max(30).nullable().optional(),
    })
    .optional(),
});

export const adminOwnerStatusSchema = z.object({
  accountStatus: z.enum(["active", "suspended", "pending_verification", "deactivated"]),
  reason: z.string().max(500).optional(),
});

export const adminOwnerNoteSchema = z.object({
  note: z.string().min(1).max(2000),
});

// ==========================================
// Admin Subscriptions & Plans
// ==========================================

export const adminCreatePlanSchema = z.object({
  code: z.string().min(2).max(48).regex(/^[a-z0-9_-]+$/),
  name: z.string().min(2).max(120),
  description: z.string().max(500).default(""),
  billingCycle: z.enum(["monthly", "yearly", "trial", "custom"]),
  durationDays: z.number().int().min(1).max(3650),
  priceInPaise: z.number().int().min(0).max(100_000_000),
  trialDays: z.number().int().min(0).max(365).default(0),
  features: z.array(z.string().max(200)).default([]),
  isActive: z.boolean().default(true),
  sortOrder: z.number().int().default(0),
});

export const adminUpdatePlanSchema = adminCreatePlanSchema.partial();

export const adminCreateSubscriptionSchema = z.object({
  ownerId: z.string().uuid(),
  planId: z.string().uuid(),
  status: z.enum(["free_trial", "active", "expiring_soon", "expired", "cancelled", "payment_pending"]).default("active"),
  durationDays: z.number().int().min(1).max(3650).optional(),
  couponCode: z.string().max(48).optional(),
  notes: z.string().max(1000).optional(),
});

export const adminUpdateSubscriptionSchema = z.object({
  planId: z.string().uuid().optional(),
  status: z.enum(["free_trial", "active", "expiring_soon", "expired", "cancelled", "payment_pending"]).optional(),
  expiryDate: z.string().datetime().optional(),
  autoRenew: z.boolean().optional(),
  notes: z.string().max(1000).optional(),
});

export const adminExtendSubscriptionSchema = z.object({
  extendDays: z.number().int().min(1).max(3650),
  reason: z.string().max(500).optional(),
});

export const adminCancelSubscriptionSchema = z.object({
  reason: z.string().min(2).max(500),
});

// ==========================================
// Admin Payments & Refunds
// ==========================================

export const adminRefundPaymentSchema = z.object({
  amountInPaise: z.number().int().positive().optional(),
  reason: z.string().min(2).max(500),
});

// ==========================================
// Admin Notifications
// ==========================================

export const adminNotificationSchema = z.object({
  title: z.string().min(2).max(200),
  message: z.string().min(2).max(2000),
  imageUrl: z.string().url().optional().or(z.literal("")),
  category: z.enum([
    "general_announcement",
    "subscription_reminder",
    "payment_update",
    "new_feature",
    "promotional_offer",
    "important_account_notice",
  ]),
  targetScreen: z
    .enum(["dashboard", "subscription", "payment_history", "feature_info", "support", "profile"])
    .default("dashboard"),
  audienceType: z.enum([
    "individual",
    "all_owners",
    "active_subscribers",
    "expired_subscribers",
    "monthly_users",
    "yearly_users",
    "trial_users",
    "inactive_users",
    "custom",
  ]),
  channels: z.enum(["push", "email", "both"]).default("both"),
  targetOwnerIds: z.array(z.string().uuid()).default([]),
  targetEmails: z.array(z.string().email().max(255)).default([]),
  targetMobiles: z.array(z.string().min(7).max(20)).default([]),
  scheduledFor: z.string().datetime().optional(),
});

// ==========================================
// Admin Support & Coupons & Settings
// ==========================================

export const adminSupportReplySchema = z.object({
  message: z.string().min(1).max(4000),
  isInternalNote: z.boolean().default(false),
  status: z.enum(["open", "in_progress", "resolved", "closed"]).optional(),
});

export const adminSupportStatusSchema = z.object({
  status: z.enum(["open", "in_progress", "resolved", "closed"]).optional(),
  priority: z.enum(["low", "medium", "high", "urgent"]).optional(),
});

export const adminCouponSchema = z.object({
  code: z.string().min(2).max(48).transform((v) => v.toUpperCase().trim()),
  title: z.string().min(2).max(160),
  description: z.string().max(500).default(""),
  campaignType: z.enum(["promotional", "free_trial", "renewal_discount", "annual_special"]).default("promotional"),
  discountType: z.enum(["percentage", "fixed"]),
  discountValue: z.number().int().positive(),
  maxDiscountInPaise: z.number().int().positive().nullable().optional(),
  eligiblePlanCodes: z.array(z.string()).default([]),
  usageLimit: z.number().int().positive().nullable().optional(),
  startDate: z.string().datetime(),
  expiryDate: z.string().datetime(),
  isActive: z.boolean().default(true),
});

export const adminUpdateCouponSchema = adminCouponSchema.partial();

export const adminSettingsUpdateSchema = z.object({
  latestAppVersion: z.string().min(1).max(32).optional(),
  latestVersionCode: z.number().int().min(1).optional(),
  minSupportedVersion: z.string().min(1).max(32).optional(),
  minSupportedVersionCode: z.number().int().min(1).optional(),
  forceUpdate: z.boolean().optional(),
  updateAvailable: z.boolean().optional(),
  updateMessage: z.string().max(1000).optional(),
  maintenanceMode: z.boolean().optional(),
  maintenanceNotice: z.string().max(1000).optional(),
  playStoreUrl: z.string().max(500).optional(),
  supportEmail: z.string().email().max(255).optional(),
  supportPhone: z.string().max(32).optional(),
  supportWhatsapp: z.string().max(32).optional(),
  privacyPolicy: z.string().max(20000).optional(),
  termsAndConditions: z.string().max(20000).optional(),
  notificationDefaults: z
    .object({
      expiryReminderDaysBefore: z.array(z.number().int().min(1).max(60)),
      enablePaymentReceipts: z.boolean(),
      enableSupportAlerts: z.boolean(),
    })
    .optional(),
});

export const adminCreateUserSchema = z.object({
  email: z.string().email().max(255),
  fullName: z.string().min(2).max(160),
  password: z.string().min(8).max(200),
  roleSlug: z.enum(["super_admin", "support_admin", "finance_admin", "marketing_admin"]),
});

export const adminUpdateUserSchema = z.object({
  fullName: z.string().min(2).max(160).optional(),
  roleSlug: z.enum(["super_admin", "support_admin", "finance_admin", "marketing_admin"]).optional(),
  isActive: z.boolean().optional(),
});

// ==========================================
// Android App (/api/v1/*) Schemas
// ==========================================

export const androidSendOtpSchema = z
  .object({
    channel: z.enum(["mobile", "email"]).optional(),
    countryCode: z
      .string()
      .regex(/^\+\d{1,4}$/, "Valid country code required, e.g. +91")
      .default("+91"),
    mobileNumber: z.string().regex(/^\d{7,15}$/, "Valid mobile number digits required").optional(),
    email: z.string().email("Valid email address required").max(255).optional(),
    isResend: z.boolean().optional().default(false),
  })
  .refine(
    (d) => (d.channel === "email" ? Boolean(d.email) : Boolean(d.email || d.mobileNumber)),
    { message: "Either email or mobileNumber is required" }
  );

export const androidVerifyOtpSchema = z
  .object({
    channel: z.enum(["mobile", "email"]).optional(),
    countryCode: z.string().regex(/^\+\d{1,4}$/).default("+91"),
    mobileNumber: z.string().regex(/^\d{7,15}$/).optional(),
    email: z.string().email().max(255).optional(),
    otp: z.string().regex(/^\d{4,8}$/, "Valid OTP code required"),
    ownerName: z.string().max(160).optional(),
    device: z
      .object({
        deviceIdentifier: z.string().min(4).max(160),
        deviceModel: z.string().min(1).max(160),
        androidVersion: z.string().min(1).max(40),
        appVersion: z.string().min(1).max(40),
        appVersionCode: z.number().int().optional(),
        fcmToken: z.string().max(4096).optional(),
      })
      .optional(),
  })
  .refine(
    (d) => (d.channel === "email" ? Boolean(d.email) : Boolean(d.email || d.mobileNumber)),
    { message: "Either email or mobileNumber is required" }
  );

export const androidSendEmailOtpSchema = z.object({
  email: z.string().email("Valid email address required").max(255),
  purpose: z.enum(["owner_email_auth", "owner_email_verify"]).default("owner_email_auth"),
  isResend: z.boolean().optional().default(false),
});

export const androidVerifyEmailOtpSchema = z.object({
  email: z.string().email("Valid email address required").max(255),
  otp: z.string().regex(/^\d{6}$/, "Valid 6-digit OTP code required"),
  ownerName: z.string().max(160).optional(),
  device: z
    .object({
      deviceIdentifier: z.string().min(4).max(160),
      deviceModel: z.string().min(1).max(160),
      androidVersion: z.string().min(1).max(40),
      appVersion: z.string().min(1).max(40),
      appVersionCode: z.number().int().optional(),
      fcmToken: z.string().max(4096).optional(),
    })
    .optional(),
});

export const androidOwnerEmailVerifySchema = z.object({
  email: z.string().email("Valid email address required").max(255),
  otp: z.string().regex(/^\d{6}$/, "Valid 6-digit OTP code required"),
});

export const androidRefreshTokenSchema = z.object({
  refreshToken: z.string().min(20),
});

export const androidOwnerUpdateSchema = z.object({
  fullName: z.string().min(1).max(160).optional(),
  email: z.string().email().max(255).nullable().optional(),
});

export const androidShopSchema = z.object({
  shopName: z.string().min(1).max(200),
  shopType: z.string().min(1).max(100).default("Retail Store"),
  shopAddress: z.string().max(500).default(""),
  city: z.string().max(120).default(""),
  state: z.string().max(120).default(""),
  pinCode: z.string().max(16).default(""),
  gstin: z.string().max(24).nullable().optional(),
  contactNumber: z.string().max(30).nullable().optional(),
});

export const androidShopPatchSchema = androidShopSchema.partial();

export const androidCreateOrderSchema = z.object({
  planId: z.string().uuid().optional(),
  planCode: z.string().max(48).optional(),
  couponCode: z.string().max(48).optional(),
  idempotencyKey: z.string().min(8).max(128),
});

export const androidVerifyPaymentSchema = z.object({
  razorpayOrderId: z.string().min(4).max(128),
  razorpayPaymentId: z.string().min(4).max(128),
  razorpaySignature: z.string().min(8).max(512),
});

export const androidRegisterDeviceSchema = z.object({
  deviceIdentifier: z.string().min(4).max(160),
  deviceModel: z.string().min(1).max(160),
  androidVersion: z.string().min(1).max(40),
  appVersion: z.string().min(1).max(40),
  appVersionCode: z.number().int().optional(),
  fcmToken: z.string().max(4096).optional(),
  registeredAt: z.string().datetime().optional(),
});

export const androidFcmTokenSchema = z.object({
  deviceIdentifier: z.string().min(4).max(160),
  fcmToken: z.string().min(10).max(4096),
});

export const androidDeleteDeviceSchema = z.object({
  deviceIdentifier: z.string().min(4).max(160).optional(),
});

export const androidSupportCreateSchema = z.object({
  subject: z.string().min(3).max(240),
  message: z.string().min(5).max(4000),
  category: z.string().max(80).default("general"),
  priority: z.enum(["low", "medium", "high", "urgent"]).default("medium"),
});

export const androidSupportReplySchema = z.object({
  message: z.string().min(1).max(4000),
});
