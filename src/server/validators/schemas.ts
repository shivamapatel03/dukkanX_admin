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
      upiId: z.string().max(120).nullable().optional(),
      shopTimings: z.string().max(120).optional(),
      shopTagline: z.string().max(240).optional(),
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
  asTrial: z.boolean().optional(),
});

export const adminBulkExtendTrialsSchema = z.object({
  extendDays: z.number().int().min(1).max(365),
  includeExpiredTrials: z.boolean().default(false),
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
  channels: z.enum(["push", "email", "both"]).default("push"),
  targetOwnerIds: z.array(z.string().uuid()).default([]),
  targetEmails: z.array(z.string().email().max(255)).default([]),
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

// ==========================================
// Admin Public Website Announcements (dukkanweb)
// ==========================================

export const adminWebsiteAnnouncementSettingsSchema = z.object({
  pageTitle: z.string().trim().min(2).max(160).optional(),
  pageSubtitle: z.string().trim().max(1000).optional(),
  testAppCtaLabel: z.string().trim().min(1).max(64).optional(),
  testAppUrl: z.string().trim().max(1000).optional(),
  testBuildVersion: z.string().trim().max(64).optional(),
  popupEnabled: z.boolean().optional(),
  popupBadge: z.string().trim().max(48).optional(),
  popupTitle: z.string().trim().min(2).max(160).optional(),
  popupMessage: z.string().trim().max(1000).optional(),
  popupCtaText: z.string().trim().max(48).optional(),
});

export const adminWebsiteAnnouncementCreateSchema = z.object({
  badge: z.string().trim().min(1).max(48).default("App Update"),
  version: z.string().trim().max(48).default(""),
  title: z.string().trim().min(2).max(200),
  summary: z.string().trim().min(2).max(4000),
  actionLabel: z.string().trim().max(64).default(""),
  actionUrl: z.string().trim().max(1000).default(""),
  isPinned: z.boolean().default(false),
  showInPopup: z.boolean().default(false),
  isPublished: z.boolean().default(true),
  sortOrder: z.number().int().min(0).max(10000).default(0),
});

export const adminWebsiteAnnouncementUpdateSchema =
  adminWebsiteAnnouncementCreateSchema.partial();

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

const androidDevicePayloadSchema = z
  .object({
    deviceIdentifier: z.string().min(1).max(160),
    deviceModel: z.string().min(1).max(160),
    androidVersion: z.string().min(1).max(40),
    appVersion: z.string().min(1).max(40),
    appVersionCode: z.number().int().nullable().optional(),
    fcmToken: z.string().max(4096).nullable().optional(),
  })
  .nullable()
  .optional();

export const androidSendOtpSchema = z.object({
  countryCode: z.string().max(10).optional().default("+91"),
  mobileNumber: z.string().min(6, "Valid mobile number required").max(24),
  isResend: z.boolean().optional().default(false),
});

export const androidVerifyOtpSchema = z.object({
  countryCode: z.string().max(10).optional().default("+91"),
  mobileNumber: z.string().min(6, "Valid mobile number required").max(24),
  otp: z.string().regex(/^\d{4,8}$/, "Valid OTP code required"),
  ownerName: z.string().max(160).optional(),
  device: androidDevicePayloadSchema,
});

export const androidGoogleAuthSchema = z.object({
  idToken: z.string().min(20, "Valid Google ID token required"),
  device: androidDevicePayloadSchema,
});

export const androidSendEmailOtpSchema = z.object({
  email: z.string().trim().email("Valid email address required").max(255),
  purpose: z
    .enum(["owner_email_auth", "owner_email_verify"])
    .optional()
    .default("owner_email_auth"),
  isResend: z.boolean().optional().default(false),
});

export const androidVerifyEmailOtpSchema = z.object({
  email: z.string().trim().email("Valid email address required").max(255),
  otp: z.string().regex(/^\d{4,8}$/, "Valid OTP code required"),
  ownerName: z.string().max(160).optional(),
  device: androidDevicePayloadSchema,
});

export const androidOwnerEmailVerifySchema = z.object({
  email: z.string().trim().email("Valid email address required").max(255),
  otp: z.string().regex(/^\d{4,8}$/, "Valid OTP code required"),
});

export const androidLinkPhoneSchema = z.object({
  countryCode: z.string().max(10).optional().default("+91"),
  mobileNumber: z.string().min(6, "Valid mobile number required").max(24),
  otp: z.string().regex(/^\d{4,8}$/, "Valid OTP code required"),
});

export const androidLinkGoogleSchema = z.object({
  idToken: z.string().min(20, "Valid Google ID token required"),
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
  upiId: z.string().max(120).nullable().optional(),
  shopTimings: z.string().max(120).optional(),
  shopTagline: z.string().max(240).optional(),
  currencySymbol: z.string().max(12).optional(),
  isGstEnabled: z.boolean().optional(),
  isGstInclusive: z.boolean().optional(),
});

export const androidShopPatchSchema = androidShopSchema.partial();

const optionalUuidField = z
  .string()
  .nullable()
  .optional()
  .transform((v) => {
    const trimmed = v?.trim();
    return trimmed ? trimmed : undefined;
  })
  .refine((v) => v === undefined || z.string().uuid().safeParse(v).success, {
    message: "Invalid UUID format for planId",
  });

const optionalShortStringField = (max: number) =>
  z
    .string()
    .max(max)
    .nullable()
    .optional()
    .transform((v) => {
      const trimmed = v?.trim();
      return trimmed ? trimmed : undefined;
    });

export const androidValidateCouponSchema = z.object({
  planId: optionalUuidField,
  planCode: optionalShortStringField(48),
  couponCode: z
    .string()
    .transform((v) => v.toUpperCase().trim())
    .refine((v) => v.length >= 2 && v.length <= 48, {
      message: "Please enter a valid coupon code",
    }),
});

export const androidCreateOrderSchema = z.object({
  planId: optionalUuidField,
  planCode: optionalShortStringField(48),
  couponCode: optionalShortStringField(48),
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

export const androidPublicSupportCreateSchema = z
  .object({
    contactName: z
      .string()
      .trim()
      .max(160)
      .optional()
      .transform((v) => v || undefined),
    contactPhone: z
      .string()
      .trim()
      .max(30)
      .optional()
      .transform((v) => v || undefined)
      .refine((v) => v === undefined || v.length >= 6, {
        message: "Please enter a valid mobile number",
      }),
    contactEmail: z
      .string()
      .trim()
      .max(255)
      .optional()
      .transform((v) => (v ? v.toLowerCase() : undefined))
      .refine((v) => v === undefined || z.string().email().safeParse(v).success, {
        message: "Please enter a valid email address",
      }),
    subject: z.string().trim().min(3, "Subject must be at least 3 characters").max(240),
    message: z.string().trim().min(5, "Please describe the issue").max(4000),
    category: z.string().trim().max(80).default("login_issue"),
    priority: z.enum(["low", "medium", "high", "urgent"]).default("high"),
    appVersion: z
      .string()
      .trim()
      .max(40)
      .optional()
      .transform((v) => v || undefined),
    deviceModel: z
      .string()
      .trim()
      .max(160)
      .optional()
      .transform((v) => v || undefined),
  })
  .superRefine((data, ctx) => {
    if (!data.contactPhone && !data.contactEmail) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["contactPhone"],
        message: "Please enter either a mobile number or email so our team can contact you",
      });
    }
  });

export const androidSupportReplySchema = z.object({
  message: z.string().min(1).max(4000),
});

// ==========================================
// Promotional Banners (Dashboard App)
// ==========================================

const bannerImageSchema = z
  .string()
  .max(2_200_000, "Uploaded banner image is too large (max ~1.5 MB)")
  .refine(
    (val) => {
      const trimmed = val.trim();
      if (!trimmed) return true;
      if (trimmed.startsWith("data:image/")) {
        return /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(trimmed);
      }
      try {
        const u = new URL(trimmed);
        return u.protocol === "https:" || u.protocol === "http:";
      } catch {
        return false;
      }
    },
    { message: "Provide a valid http(s) image URL or upload a PNG/JPG/WEBP image" }
  );

const hexColorSchema = z
  .string()
  .regex(/^#[0-9A-Fa-f]{6}$/, "Valid 6-digit hex color required (e.g. #A3F45B)");

const actionUrlSchema = z
  .string()
  .max(1000)
  .refine(
    (val) => {
      const trimmed = val.trim();
      if (!trimmed) return true;
      try {
        const u = new URL(trimmed);
        return u.protocol === "https:" || u.protocol === "http:";
      } catch {
        return false;
      }
    },
    { message: "Redirect URL must be a valid http:// or https:// website link" }
  );

const adminBannerBaseSchema = z.object({
  bannerType: z.enum(["image_only", "text_card"]).default("image_only"),
  title: z.string().max(160).default("Image Banner"),
  subtitle: z.string().max(400).default(""),
  badgeText: z.string().max(48).default(""),
  imageUrl: bannerImageSchema.default(""),
  ctaText: z.string().max(48).default("Explore"),
  actionType: z.enum(["screen", "external_url", "coupon", "none"]).default("screen"),
  targetScreen: z
    .enum(["dashboard", "subscription", "payment_history", "feature_info", "support", "profile"])
    .default("subscription"),
  actionUrl: actionUrlSchema.nullable().optional(),
  couponCode: z
    .string()
    .max(48)
    .transform((v) => v.toUpperCase().trim())
    .nullable()
    .optional(),
  placement: z.enum(["home_dashboard", "subscription_screen", "all"]).default("home_dashboard"),
  targetAudience: z
    .enum([
      "all_owners",
      "free_trial",
      "active_subscribers",
      "expired_subscribers",
      "monthly_users",
      "yearly_users",
    ])
    .default("all_owners"),
  themePreset: z.string().max(32).default("obsidian"),
  backgroundColor: hexColorSchema.default("#151515"),
  accentColor: hexColorSchema.default("#A3F45B"),
  titleColor: hexColorSchema.default("#FFFFFF"),
  subtitleColor: hexColorSchema.default("#A5A5A5"),
  ctaBgColor: hexColorSchema.default("#A3F45B"),
  ctaTextColor: hexColorSchema.default("#050900"),
  textAlign: z.enum(["left", "center", "right"]).default("left"),
  sortOrder: z.number().int().min(1).max(999).default(1),
  startDate: z.string().datetime().optional(),
  expiryDate: z.string().datetime().nullable().optional(),
  isActive: z.boolean().default(true),
});

export const adminBannerSchema = adminBannerBaseSchema.superRefine((data, ctx) => {
  if (data.bannerType === "image_only" && !data.imageUrl.trim()) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["imageUrl"],
      message: "Banner image URL or uploaded image is required for Image Banner mode",
    });
  }
  if (data.bannerType === "text_card" && data.title.trim().length < 2) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["title"],
      message: "Headline (at least 2 characters) is required for Text & Headings Banner mode",
    });
  }
  if (data.actionType === "external_url" && (!data.actionUrl || !data.actionUrl.trim())) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["actionUrl"],
      message: "Please paste a valid https:// website URL for the Explore button redirect",
    });
  }
});

export const adminUpdateBannerSchema = adminBannerBaseSchema.partial();

export const androidBannerTrackSchema = z.object({
  event: z.enum(["impression", "click"]),
});

// ==========================================
// Full Shop Retail POS Cloud Sync
// ==========================================

const syncTimestampSchema = z.union([z.string().max(64), z.number().int()]).nullable().optional();

const nullableStringWithDefault = (max: number, fallback: string) =>
  z
    .string()
    .max(max)
    .nullable()
    .optional()
    .transform((v) => {
      if (v === null || v === undefined) return fallback;
      return v;
    });

const syncCategorySchema = z.object({
  clientCategoryId: z.string().min(1).max(128),
  name: z.string().min(1).max(100),
  clientUpdatedAt: syncTimestampSchema,
  deleted: z.boolean().optional(),
  deletedAt: syncTimestampSchema,
});

const syncProductSchema = z.object({
  clientProductId: z.string().min(1).max(128),
  name: z.string().min(1).max(200),
  sku: nullableStringWithDefault(80, ""),
  barcode: nullableStringWithDefault(120, ""),
  category: nullableStringWithDefault(100, "General").transform((v) => v.trim() || "General"),
  unit: nullableStringWithDefault(32, "pcs").transform((v) => v.trim() || "pcs"),
  purchasePriceInPaise: z.number().int().min(0).default(0),
  sellingPriceInPaise: z.number().int().min(0).default(0),
  mrpInPaise: z.number().int().min(0).default(0),
  gstPercent: z.number().min(0).max(100).default(0),
  stockQuantity: z.number().default(0),
  lowStockThreshold: z.number().min(0).default(5),
  isActive: z.boolean().default(true),
  clientUpdatedAt: syncTimestampSchema,
  deleted: z.boolean().optional(),
  deletedAt: syncTimestampSchema,
});

const syncCustomerSchema = z.object({
  clientCustomerId: z.string().min(1).max(128),
  fullName: z.string().min(1).max(160),
  phoneNumber: nullableStringWithDefault(30, ""),
  address: nullableStringWithDefault(500, ""),
  totalPurchasesInPaise: z.number().int().min(0).default(0),
  udhaarBalanceInPaise: z.number().int().default(0),
  creditLimitInPaise: z.number().int().min(0).default(0),
  notes: nullableStringWithDefault(1000, ""),
  clientUpdatedAt: syncTimestampSchema,
  deleted: z.boolean().optional(),
  deletedAt: syncTimestampSchema,
});

const syncBillItemSchema = z.object({
  clientProductId: z
    .string()
    .max(128)
    .nullable()
    .optional()
    .transform((v) => v ?? undefined),
  name: z.string().min(1).max(200),
  quantity: z.number(),
  unit: z
    .string()
    .max(32)
    .nullable()
    .optional()
    .transform((v) => v ?? undefined),
  unitPriceInPaise: z.number().int().min(0),
  discountInPaise: z
    .number()
    .int()
    .min(0)
    .nullable()
    .optional()
    .transform((v) => v ?? 0),
  gstPercent: z
    .number()
    .min(0)
    .max(100)
    .nullable()
    .optional()
    .transform((v) => v ?? 0),
  totalInPaise: z.number().int(),
});

const syncBillSchema = z.object({
  clientBillId: z.string().min(1).max(128),
  billNumber: z.string().min(1).max(64),
  clientCustomerId: z.string().max(128).nullable().optional(),
  customerName: nullableStringWithDefault(160, "Walk-in Customer").transform(
    (v) => v.trim() || "Walk-in Customer"
  ),
  customerPhone: nullableStringWithDefault(30, ""),
  subtotalInPaise: z.number().int().default(0),
  discountInPaise: z.number().int().min(0).default(0),
  gstInPaise: z.number().int().min(0).default(0),
  totalInPaise: z.number().int().default(0),
  paidAmountInPaise: z.number().int().min(0).default(0),
  udhaarAmountInPaise: z.number().int().min(0).default(0),
  paymentMode: z
    .string()
    .default("cash")
    .transform((v) => v.trim().toLowerCase())
    .pipe(z.enum(["cash", "upi", "card", "udhaar", "split"])),
  status: z
    .string()
    .default("paid")
    .transform((v) => v.trim().toLowerCase())
    .pipe(z.enum(["paid", "partial", "udhaar", "cancelled"])),
  items: z.array(syncBillItemSchema).max(500).default([]),
  billedAt: syncTimestampSchema,
  clientUpdatedAt: syncTimestampSchema,
  deleted: z.boolean().optional(),
  deletedAt: syncTimestampSchema,
});

const syncUdhaarEntrySchema = z.object({
  clientEntryId: z.string().min(1).max(128),
  clientCustomerId: z.string().min(1).max(128),
  clientBillId: z.string().max(128).nullable().optional(),
  entryType: z
    .string()
    .transform((v) => {
      const normalized = v.trim().toLowerCase();
      if (normalized === "credit") return "credit_given";
      if (normalized === "payment") return "payment_received";
      return normalized;
    })
    .pipe(z.enum(["credit_given", "payment_received", "adjustment"])),
  amountInPaise: z.number().int().min(0).default(0),
  paymentMode: z
    .string()
    .default("cash")
    .transform((v) => v.trim().toLowerCase())
    .pipe(z.enum(["cash", "upi", "card", "bank", "other"])),
  note: nullableStringWithDefault(500, ""),
  recordedAt: syncTimestampSchema,
  clientUpdatedAt: syncTimestampSchema,
  deleted: z.boolean().optional(),
  deletedAt: syncTimestampSchema,
});

const syncStockLogSchema = z.object({
  clientLogId: z.string().min(1).max(128),
  clientProductId: z.string().min(1).max(128),
  productName: nullableStringWithDefault(200, ""),
  adjustmentType: z
    .string()
    .default("CORRECTION")
    .transform((v) => v.trim().toUpperCase())
    .pipe(z.enum(["RESTOCK", "SALE", "CORRECTION", "DAMAGE"])),
  quantityChange: z.number().default(0),
  previousStock: z.number().default(0),
  newStock: z.number().default(0),
  note: nullableStringWithDefault(500, ""),
  adjustedAt: syncTimestampSchema,
  clientUpdatedAt: syncTimestampSchema,
  deleted: z.boolean().optional(),
  deletedAt: syncTimestampSchema,
});

export const androidSyncPushSchema = z.object({
  deviceIdentifier: z.string().max(160).optional(),
  appVersion: z.string().max(40).optional(),
  owner: z
    .object({
      fullName: z.string().min(1).max(160).optional(),
    })
    .optional(),
  shop: androidShopPatchSchema.optional(),
  categories: z.array(syncCategorySchema).max(500).default([]),
  products: z.array(syncProductSchema).max(1000).default([]),
  customers: z.array(syncCustomerSchema).max(1000).default([]),
  bills: z.array(syncBillSchema).max(1000).default([]),
  udhaarEntries: z.array(syncUdhaarEntrySchema).max(1000).default([]),
  stockLogs: z.array(syncStockLogSchema).max(2000).default([]),
  appSettings: z.record(z.string(), z.unknown()).optional(),
});
