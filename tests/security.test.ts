import crypto from "crypto";
import { describe, it, expect } from "vitest";
import * as OTPAuth from "otpauth";
import {
  hashPassword,
  verifyPassword,
  signAdminAccessToken,
  verifyAdminAccessToken,
  signOwnerAccessToken,
  verifyOwnerAccessToken,
  createTotpSecret,
  verifyTotpCode,
  verifyHmacSha256Signature,
  generateNumericOtp,
} from "@/server/auth/crypto";
import {
  hasPermission,
  DEFAULT_ROLE_DEFINITIONS,
} from "@/server/auth/permissions";
import { checkRateLimit, resetRateLimit } from "@/server/auth/rate-limit";
import * as schema from "@/server/db/schema";
import { buildOpenApiSpec } from "@/server/openapi/spec";
import { getOtpConfigStatus } from "@/server/integrations/otp";
import { getEmailConfigStatus } from "@/server/integrations/email";
import {
  sanitizeRazorpayCredential,
  verifyRazorpayPaymentSignature,
} from "@/server/integrations/razorpay";
import { normalizePhoneNumber } from "@/server/integrations/twilio";
import { maskEmailAddress } from "@/lib/utils";
import {
  adminBannerSchema,
  androidCreateOrderSchema,
  androidGoogleAuthSchema,
  androidOwnerEmailVerifySchema,
  androidPublicSupportCreateSchema,
  androidSendEmailOtpSchema,
  androidSendOtpSchema,
  androidSyncPushSchema,
  androidValidateCouponSchema,
  androidVerifyEmailOtpSchema,
  androidVerifyOtpSchema,
} from "@/server/validators/schemas";

describe("DukaanX Security & RBAC", () => {
  it("hashes and verifies admin passwords securely", async () => {
    const hash = await hashPassword("SuperSecret!2026");
    expect(hash).not.toBe("SuperSecret!2026");
    expect(await verifyPassword("SuperSecret!2026", hash)).toBe(true);
    expect(await verifyPassword("WrongPassword", hash)).toBe(false);
  }, 15_000);

  it("signs and verifies Admin & Owner JWT tokens without cross-acceptance", async () => {
    const adminToken = await signAdminAccessToken({
      sub: "admin-123",
      email: "admin@dukaanx.in",
      roleSlug: "super_admin",
      permissions: ["overview.read"],
    });
    const decodedAdmin = await verifyAdminAccessToken(adminToken);
    expect(decodedAdmin.sub).toBe("admin-123");
    expect(decodedAdmin.roleSlug).toBe("super_admin");

    const ownerToken = await signOwnerAccessToken({
      sub: "owner-456",
      ownerCode: "DX-OWN-123456",
      email: "owner@dukaanx.in",
    });
    const decodedOwner = await verifyOwnerAccessToken(ownerToken);
    expect(decodedOwner.sub).toBe("owner-456");

    // Cross-verification must fail
    await expect(verifyAdminAccessToken(ownerToken)).rejects.toThrow();
    await expect(verifyOwnerAccessToken(adminToken)).rejects.toThrow();
  });

  it("generates and validates TOTP MFA codes", () => {
    const { secretBase32 } = createTotpSecret("admin@dukaanx.in");
    const totp = new OTPAuth.TOTP({
      issuer: "DukaanX Admin",
      algorithm: "SHA1",
      digits: 6,
      period: 30,
      secret: OTPAuth.Secret.fromBase32(secretBase32),
    });
    const validCode = totp.generate();
    expect(verifyTotpCode(secretBase32, validCode)).toBe(true);
    expect(verifyTotpCode(secretBase32, "000000")).toBe(false);
  });

  it("verifies Razorpay HMAC-SHA256 signatures safely", () => {
    const secret = "rzp_test_secret_key";
    const payload = "order_ABC123|pay_XYZ789";
    const sig = crypto
      .createHmac("sha256", secret)
      .update(payload)
      .digest("hex");

    expect(verifyHmacSha256Signature(payload, sig, secret)).toBe(true);
    expect(verifyHmacSha256Signature(payload, `  ${sig.toUpperCase()}  `, secret)).toBe(true);
    expect(verifyHmacSha256Signature(payload, "tampered", secret)).toBe(false);
    expect(
      verifyHmacSha256Signature("order_ABC123|pay_OTHER", sig, secret),
    ).toBe(false);

    expect(sanitizeRazorpayCredential(' "my_secret_123\\n" ')).toBe("my_secret_123");
    const prevSecret = process.env.RAZORPAY_KEY_SECRET;
    process.env.RAZORPAY_KEY_SECRET = `"${secret}\\n"`;
    try {
      expect(
        verifyRazorpayPaymentSignature({
          razorpayOrderId: " order_ABC123 ",
          razorpayPaymentId: " pay_XYZ789 ",
          razorpaySignature: ` ${sig.toUpperCase()} `,
        })
      ).toBe(true);
    } finally {
      if (prevSecret === undefined) {
        delete process.env.RAZORPAY_KEY_SECRET;
      } else {
        process.env.RAZORPAY_KEY_SECRET = prevSecret;
      }
    }
  });

  it("enforces role-based permissions strictly across the 4 admin roles", () => {
    expect(
      hasPermission(
        "support_admin",
        DEFAULT_ROLE_DEFINITIONS.support_admin.permissions,
        "support.write",
      ),
    ).toBe(true);
    expect(
      hasPermission(
        "support_admin",
        DEFAULT_ROLE_DEFINITIONS.support_admin.permissions,
        "payments.refund",
      ),
    ).toBe(false);
    expect(
      hasPermission(
        "support_admin",
        DEFAULT_ROLE_DEFINITIONS.support_admin.permissions,
        "admins.manage",
      ),
    ).toBe(false);

    expect(
      hasPermission(
        "finance_admin",
        DEFAULT_ROLE_DEFINITIONS.finance_admin.permissions,
        "payments.refund",
      ),
    ).toBe(true);
    expect(
      hasPermission(
        "finance_admin",
        DEFAULT_ROLE_DEFINITIONS.finance_admin.permissions,
        "notifications.send",
      ),
    ).toBe(false);

    expect(
      hasPermission(
        "marketing_admin",
        DEFAULT_ROLE_DEFINITIONS.marketing_admin.permissions,
        "notifications.send",
      ),
    ).toBe(true);
    expect(
      hasPermission(
        "marketing_admin",
        DEFAULT_ROLE_DEFINITIONS.marketing_admin.permissions,
        "owners.delete",
      ),
    ).toBe(false);

    expect(hasPermission("super_admin", [], "admins.manage")).toBe(true);
  });

  it("applies sliding-window rate limiting and numeric OTP generation", () => {
    const key = `test-rate-${Date.now()}`;
    resetRateLimit(key);
    expect(checkRateLimit(key, 2, 60_000).allowed).toBe(true);
    expect(checkRateLimit(key, 2, 60_000).allowed).toBe(true);
    expect(checkRateLimit(key, 2, 60_000).allowed).toBe(false);

    const otp = generateNumericOtp(6);
    expect(otp).toMatch(/^\d{6}$/);
  });

  it("defines full cloud-sync retail POS tables cleanly on Neon schema", () => {
    expect(schema.shopProducts).toBeDefined();
    expect(schema.shopCustomers).toBeDefined();
    expect(schema.shopBills).toBeDefined();
    expect(schema.shopUdhaarEntries).toBeDefined();
    expect(schema.shopCloudSnapshots).toBeDefined();
    expect(schema.shops.upiId).toBeDefined();
    expect(schema.shops.shopTimings).toBeDefined();
    expect(schema.shops.shopTagline).toBeDefined();

    const syncCheck = androidSyncPushSchema.safeParse({
      deviceIdentifier: "pixel-test-01",
      shop: { upiId: "didjd@okaxis", shopTimings: "8:00 AM - 10:00 PM" },
      products: [
        {
          clientProductId: "prod-1",
          name: "Amul Milk 500ml",
          sellingPriceInPaise: 2800,
          stockQuantity: 24,
        },
      ],
      customers: [
        {
          clientCustomerId: "cust-1",
          fullName: "Ramesh Kumar",
          udhaarBalanceInPaise: 45000,
        },
      ],
      bills: [
        {
          clientBillId: "bill-1",
          billNumber: "INV-001",
          totalInPaise: 5600,
          items: [
            { name: "Amul Milk 500ml", quantity: 2, unitPriceInPaise: 2800, totalInPaise: 5600 },
          ],
        },
      ],
      udhaarEntries: [
        {
          clientEntryId: "ud-1",
          clientCustomerId: "cust-1",
          entryType: "credit_given",
          amountInPaise: 45000,
        },
      ],
      appSettings: { printerWidth: "58mm", autoBackup: true },
    });
    expect(syncCheck.success).toBe(true);
  });

  it("documents all required Android /api/v1/* and Admin endpoints in OpenAPI spec", () => {
    const spec = buildOpenApiSpec();
    const paths = Object.keys(spec.paths);
    const requiredPaths = [
      "/api/v1/auth/send-otp",
      "/api/v1/auth/verify-otp",
      "/api/v1/auth/refresh",
      "/api/v1/auth/logout",
      "/api/v1/owner/profile",
      "/api/v1/owner/account-status",
      "/api/v1/shops",
      "/api/v1/shops/current",
      "/api/v1/sync/push",
      "/api/v1/sync/pull",
      "/api/v1/subscription/plans",
      "/api/v1/subscription/current",
      "/api/v1/subscription/validate-coupon",
      "/api/v1/subscription/apply-coupon",
      "/api/v1/subscription/create-order",
      "/api/v1/subscription/verify-payment",
      "/api/v1/subscription/payment-history",
      "/api/v1/devices/register",
      "/api/v1/devices/fcm-token",
      "/api/v1/devices/current",
      "/api/v1/notifications",
      "/api/v1/notifications/{id}/read",
      "/api/v1/support/tickets",
      "/api/v1/support/tickets/{id}",
      "/api/v1/support/tickets/{id}/replies",
      "/api/v1/app/config",
      "/api/admin/auth/login",
      "/api/admin/dashboard/overview",
      "/api/admin/owners",
      "/api/admin/subscriptions",
      "/api/admin/payments",
      "/api/admin/notifications/send",
      "/api/admin/devices",
      "/api/admin/support",
      "/api/admin/coupons",
      "/api/admin/activity-logs",
    ];
    for (const reqPath of requiredPaths) {
      expect(paths).toContain(reqPath);
    }
    expect(paths).toContain("/api/v1/auth/google");
    expect(paths).toContain("/api/v1/owner/link-phone/send-otp");
    expect(paths).toContain("/api/v1/owner/link-phone");
    expect(paths).toContain("/api/v1/owner/link-google");
    expect(paths).toContain("/api/admin/email-otp-logs");
    expect(paths).toContain("/api/v1/banners");
    expect(paths).toContain("/api/v1/banners/{id}/image");
    expect(paths).toContain("/api/v1/banners/{id}/track");
    expect(paths).toContain("/api/admin/banners");
    expect(paths).toContain("/api/admin/banners/{id}");
  });

  it("supports Twilio Verify OTP, Google OAuth schema, and E.164 phone normalization", () => {
    expect(schema.shopOwners.googleSub).toBeDefined();
    expect(schema.promotionalBanners).toBeDefined();
    expect(maskEmailAddress("admin@dukaanx.in")).toBe("ad***@dukaanx.in");
    expect(getOtpConfigStatus().provider).toBe("twilio-verify");

    expect(normalizePhoneNumber("+91", "9876543210")).toEqual({
      countryCode: "+91",
      mobileNumber: "9876543210",
      fullMobile: "+919876543210",
    });
    expect(normalizePhoneNumber("+91", "+91 98765 43210")).toEqual({
      countryCode: "+91",
      mobileNumber: "9876543210",
      fullMobile: "+919876543210",
    });
    expect(() => normalizePhoneNumber("+91", "12345")).toThrow();

    expect(
      androidSendOtpSchema.safeParse({ countryCode: "+91", mobileNumber: "9876543210" }).success
    ).toBe(true);
    expect(
      androidVerifyOtpSchema.safeParse({
        countryCode: "+91",
        mobileNumber: "9876543210",
        otp: "123456",
      }).success
    ).toBe(true);
    expect(
      androidGoogleAuthSchema.safeParse({
        idToken: "eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjMifQ.sig",
      }).success
    ).toBe(true);
    expect(
      androidGoogleAuthSchema.safeParse({
        idToken: "eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjMifQ.sig",
        device: {
          deviceIdentifier: "abc123",
          deviceModel: "TECNO LH8n",
          androidVersion: "14",
          appVersion: "1.0.0",
          appVersionCode: null,
          fcmToken: null,
        },
      }).success
    ).toBe(true);
    expect(
      androidGoogleAuthSchema.safeParse({
        idToken: "eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjMifQ.sig",
        device: null,
      }).success
    ).toBe(true);
  });

  it("validates image-only banners, text-card themed banners, and redirect URLs", () => {
    expect(
      adminBannerSchema.safeParse({
        bannerType: "image_only",
        imageUrl: "https://cdn.example.com/banner.png",
      }).success,
    ).toBe(true);

    expect(
      adminBannerSchema.safeParse({
        bannerType: "image_only",
        imageUrl: "data:image/webp;base64,UklGRh4AAABXRUJQVlA4",
      }).success,
    ).toBe(true);

    expect(
      adminBannerSchema.safeParse({
        bannerType: "image_only",
        imageUrl: "",
      }).success,
    ).toBe(false);

    expect(
      adminBannerSchema.safeParse({
        bannerType: "text_card",
        title: "Fresh Juice Offer",
        subtitle: "Flat 18% retailer margin",
        backgroundColor: "#262107",
        accentColor: "#FFE94A",
        titleColor: "#FFFFFF",
        subtitleColor: "#E5D9A0",
        ctaBgColor: "#FFE94A",
        ctaTextColor: "#050900",
        textAlign: "center",
        ctaText: "Explore",
        actionType: "external_url",
        actionUrl: "https://freshjuice.example.com/offer",
      }).success,
    ).toBe(true);

    expect(
      adminBannerSchema.safeParse({
        bannerType: "text_card",
        title: "",
        backgroundColor: "invalid-color",
      }).success,
    ).toBe(false);

    expect(
      adminBannerSchema.safeParse({
        bannerType: "image_only",
        imageUrl: "https://cdn.example.com/juice.png",
        actionType: "external_url",
        actionUrl: "",
      }).success,
    ).toBe(false);
  });

  it("validates Android coupon preview & nullable checkout order fields cleanly", () => {
    const validPreview = androidValidateCouponSchema.safeParse({
      planId: null,
      planCode: " yearly ",
      couponCode: " save20 ",
    });
    expect(validPreview.success).toBe(true);
    if (validPreview.success) {
      expect(validPreview.data.couponCode).toBe("SAVE20");
      expect(validPreview.data.planId).toBeUndefined();
      expect(validPreview.data.planCode).toBe("yearly");
    }

    expect(
      androidValidateCouponSchema.safeParse({
        planCode: "yearly",
        couponCode: " ",
      }).success,
    ).toBe(false);

    const validOrderWithNulls = androidCreateOrderSchema.safeParse({
      planId: "",
      planCode: "monthly",
      couponCode: "   ",
      idempotencyKey: "12345678-1234-1234-1234-123456789012",
    });
    expect(validOrderWithNulls.success).toBe(true);
    if (validOrderWithNulls.success) {
      expect(validOrderWithNulls.data.planId).toBeUndefined();
      expect(validOrderWithNulls.data.couponCode).toBeUndefined();
    }
  });

  it("validates pre-login public support tickets safely", () => {
    const validPreLoginPhone = androidPublicSupportCreateSchema.safeParse({
      contactName: "Ramesh Kirana",
      contactPhone: "+919876543210",
      subject: "OTP not received on Airtel",
      message: "Clicked continue with mobile number and did not receive OTP within 60 seconds.",
      category: "login_issue",
      appVersion: "1.0.0",
      deviceModel: "TECNO LH8n",
    });
    expect(validPreLoginPhone.success).toBe(true);

    const validPreLoginEmail = androidPublicSupportCreateSchema.safeParse({
      contactEmail: " OWNER@EXAMPLE.COM ",
      subject: "Google sign-in failed",
      message: "Google login shows error code 10 on device.",
    });
    expect(validPreLoginEmail.success).toBe(true);
    if (validPreLoginEmail.success) {
      expect(validPreLoginEmail.data.contactEmail).toBe("owner@example.com");
      expect(validPreLoginEmail.data.category).toBe("login_issue");
    }

    const missingContact = androidPublicSupportCreateSchema.safeParse({
      subject: "Need help logging in",
      message: "App does not open onboarding screen.",
    });
    expect(missingContact.success).toBe(false);
  });

  it("normalizes Android Room sync payloads including categories, stock logs, uppercase enums, and nullables", () => {
    const parsed = androidSyncPushSchema.safeParse({
      shop: {
        shopName: "Shree Kirana",
        currencySymbol: "₹",
        isGstEnabled: true,
        isGstInclusive: false,
      },
      categories: [
        { clientCategoryId: "cat-1", name: "Beverages", clientUpdatedAt: "2026-12-03T12:00:00Z" },
      ],
      products: [
        {
          clientProductId: "prod-1",
          name: "Tea Pack",
          barcode: null,
          category: null,
          unit: null,
          purchasePriceInPaise: 4000,
          sellingPriceInPaise: 5000,
          mrpInPaise: 5500,
          gstPercent: 5,
          stockQuantity: 10,
          lowStockThreshold: 2,
          clientUpdatedAt: "2026-12-03T12:00:00Z",
        },
      ],
      customers: [
        {
          clientCustomerId: "cust-1",
          fullName: "Ramesh",
          phoneNumber: "9876543210",
          address: null,
          notes: null,
          totalPurchasesInPaise: 15000,
          udhaarBalanceInPaise: 5000,
        },
      ],
      bills: [
        {
          clientBillId: "bill-1",
          billNumber: "INV-20261203-0001",
          clientCustomerId: "cust-1",
          customerName: "Ramesh",
          customerPhone: null,
          subtotalInPaise: 5000,
          discountInPaise: 0,
          gstInPaise: 250,
          totalInPaise: 5250,
          paidAmountInPaise: 5250,
          udhaarAmountInPaise: 0,
          paymentMode: "CASH",
          status: "PAID",
          items: [
            {
              clientProductId: null,
              name: "Tea Pack",
              quantity: 1,
              unit: null,
              unitPriceInPaise: 5000,
              discountInPaise: 0,
              gstPercent: 5,
              totalInPaise: 5250,
            },
          ],
        },
      ],
      udhaarEntries: [
        {
          clientEntryId: "udh-1",
          clientCustomerId: "cust-1",
          clientBillId: "bill-1",
          entryType: "CREDIT",
          amountInPaise: 5000,
          paymentMode: "CASH",
          note: null,
        },
      ],
      stockLogs: [
        {
          clientLogId: "log-1",
          clientProductId: "prod-1",
          productName: "Tea Pack",
          adjustmentType: "sale",
          quantityChange: -1,
          previousStock: 10,
          newStock: 9,
          note: null,
        },
      ],
    });

    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.products[0].barcode).toBe("");
      expect(parsed.data.products[0].category).toBe("General");
      expect(parsed.data.bills[0].paymentMode).toBe("cash");
      expect(parsed.data.bills[0].status).toBe("paid");
      expect(parsed.data.udhaarEntries[0].entryType).toBe("credit_given");
      expect(parsed.data.stockLogs[0].adjustmentType).toBe("SALE");
      expect(parsed.data.customers[0].totalPurchasesInPaise).toBe(15000);
    }
  });

  it("validates Email OTP login and owner email verification schemas cleanly", () => {
    expect(getEmailConfigStatus().from).toBeTruthy();

    const sendReq = androidSendEmailOtpSchema.safeParse({
      email: "  OWNER@SHOP.IN ",
      isResend: false,
    });
    expect(sendReq.success).toBe(true);
    if (sendReq.success) {
      expect(sendReq.data.email).toBe("OWNER@SHOP.IN");
      expect(sendReq.data.purpose).toBe("owner_email_auth");
    }

    expect(
      androidSendEmailOtpSchema.safeParse({ email: "not-an-email" }).success
    ).toBe(false);

    expect(
      androidVerifyEmailOtpSchema.safeParse({
        email: "owner@shop.in",
        otp: "123456",
        device: null,
      }).success
    ).toBe(true);

    expect(
      androidOwnerEmailVerifySchema.safeParse({
        email: "owner@shop.in",
        otp: "123456",
      }).success
    ).toBe(true);
  });
});
