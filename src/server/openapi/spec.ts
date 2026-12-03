export function buildOpenApiSpec(baseUrl = "http://localhost:3000") {
  return {
    openapi: "3.1.0",
    info: {
      title: "DukaanX Super Admin & Central Backend API",
      version: "1.0.0",
      description:
        "Central platform REST API for DukaanX Super Admin Dashboard (/api/admin/*) and Offline-First + Cloud-Synced Android App (/api/v1/*), including shop products, customers, GST bills, udhaar ledger, and app preferences.",
    },
    servers: [{ url: baseUrl, description: "Primary DukaanX Backend" }],
    components: {
      securitySchemes: {
        AdminCookieAuth: {
          type: "apiKey",
          in: "cookie",
          name: "dx_admin_access",
          description: "HTTP-only signed Admin JWT cookie",
        },
        OwnerBearerAuth: {
          type: "http",
          scheme: "bearer",
          bearerFormat: "JWT",
          description: "Android Shop Owner JWT Bearer token",
        },
        CronBearerAuth: {
          type: "http",
          scheme: "bearer",
          description: "CRON_SECRET authorization header",
        },
      },
    },
    tags: [
      { name: "Android Auth", description: "Google OAuth Sign-In, Twilio SMS OTP verification & session refresh" },
      { name: "Android Owner & Shop", description: "Owner profile, status, and shop registration" },
      { name: "Android Subscription & Payment", description: "Dynamic plans, Razorpay orders & verification" },
      { name: "Android Devices & Notifications", description: "Device registration, FCM token sync, inbox" },
      { name: "Android Support & Config", description: "Support tickets and app version/maintenance config" },
      { name: "Admin Auth", description: "Private Super Admin login, MFA, password reset" },
      { name: "Admin Dashboard & Analytics", description: "Real-time Neon KPIs and analytics" },
      { name: "Admin Owners & Subscriptions", description: "Owner management, subscriptions, plans, refunds" },
      { name: "Admin Notifications, Devices, Support, Coupons, Logs", description: "Platform administration modules" },
      { name: "Webhooks & Cron", description: "Razorpay webhook & scheduled subscription expiry checks" },
    ],
    paths: {
      // Android Auth
      "/api/v1/auth/google": {
        post: {
          tags: ["Android Auth"],
          summary: "Verify Google OAuth ID Token, create/retrieve shop owner, and issue session tokens",
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["idToken"],
                  properties: {
                    idToken: { type: "string" },
                  },
                },
              },
            },
          },
          responses: { "200": { description: "Authenticated owner session + subscription status" } },
        },
      },
      "/api/v1/auth/send-otp": {
        post: {
          tags: ["Android Auth"],
          summary: "Send Phone SMS OTP via Twilio Verify v2 API",
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["mobileNumber"],
                  properties: {
                    countryCode: { type: "string", default: "+91", example: "+91" },
                    mobileNumber: { type: "string", example: "9876543210" },
                    isResend: { type: "boolean", default: false },
                  },
                },
              },
            },
          },
          responses: { "200": { description: "Twilio SMS OTP dispatched" }, "429": { description: "Rate limited" } },
        },
      },
      "/api/v1/auth/verify-otp": {
        post: {
          tags: ["Android Auth"],
          summary: "Verify Twilio SMS OTP, create/retrieve owner, issue secure session tokens",
          responses: { "200": { description: "Authenticated owner session + subscription status" } },
        },
      },
      "/api/v1/auth/send-email-otp": {
        post: {
          tags: ["Android Auth"],
          summary: "Send 6-digit Email OTP via SMTP for shop owner login",
          responses: { "200": { description: "Email OTP dispatched" }, "429": { description: "Rate limited" } },
        },
      },
      "/api/v1/auth/verify-email-otp": {
        post: {
          tags: ["Android Auth"],
          summary: "Verify Email OTP, create/retrieve owner, issue secure session tokens",
          responses: { "200": { description: "Authenticated owner session + subscription status" } },
        },
      },
      "/api/v1/owner/email/send-otp": {
        post: {
          tags: ["Android Owner & Shop"],
          security: [{ OwnerBearerAuth: [] }],
          summary: "Send Email OTP to verify or link email address on authenticated owner account",
          responses: { "200": { description: "Email OTP dispatched" } },
        },
      },
      "/api/v1/owner/email/verify-otp": {
        post: {
          tags: ["Android Owner & Shop"],
          security: [{ OwnerBearerAuth: [] }],
          summary: "Verify Email OTP and attach verified email address to authenticated owner",
          responses: { "200": { description: "Email verified" } },
        },
      },
      "/api/v1/owner/link-phone/send-otp": {
        post: {
          tags: ["Android Owner & Shop"],
          security: [{ OwnerBearerAuth: [] }],
          summary: "Send Twilio SMS OTP to link a phone number to an existing owner account",
          responses: { "200": { description: "SMS OTP dispatched" } },
        },
      },
      "/api/v1/owner/link-phone": {
        post: {
          tags: ["Android Owner & Shop"],
          security: [{ OwnerBearerAuth: [] }],
          summary: "Verify Twilio SMS OTP and link mobile number to authenticated owner",
          responses: { "200": { description: "Phone linked" } },
        },
      },
      "/api/v1/owner/link-google": {
        post: {
          tags: ["Android Owner & Shop"],
          security: [{ OwnerBearerAuth: [] }],
          summary: "Verify Google ID token and link Google account to authenticated owner",
          responses: { "200": { description: "Google account linked" } },
        },
      },
      "/api/v1/auth/refresh": {
        post: {
          tags: ["Android Auth"],
          summary: "Rotate refresh token and obtain fresh access token",
          responses: { "200": { description: "Refreshed tokens" } },
        },
      },
      "/api/v1/auth/logout": {
        post: {
          tags: ["Android Auth"],
          security: [{ OwnerBearerAuth: [] }],
          summary: "Revoke active owner session tokens",
          responses: { "200": { description: "Logged out" } },
        },
      },
      // Android Owner & Shop
      "/api/v1/owner/profile": {
        get: {
          tags: ["Android Owner & Shop"],
          security: [{ OwnerBearerAuth: [] }],
          summary: "Get authenticated owner & shop profile",
          responses: { "200": { description: "Owner profile" } },
        },
        patch: {
          tags: ["Android Owner & Shop"],
          security: [{ OwnerBearerAuth: [] }],
          summary: "Update editable owner profile fields",
          responses: { "200": { description: "Updated owner profile" } },
        },
      },
      "/api/v1/owner/account-status": {
        get: {
          tags: ["Android Owner & Shop"],
          security: [{ OwnerBearerAuth: [] }],
          summary: "Get authoritative owner account & verification status",
          responses: { "200": { description: "Account status" } },
        },
      },
      "/api/v1/shops": {
        post: {
          tags: ["Android Owner & Shop"],
          security: [{ OwnerBearerAuth: [] }],
          summary: "Create shop registration profile for owner",
          responses: { "201": { description: "Shop created" } },
        },
      },
      "/api/v1/shops/current": {
        get: {
          tags: ["Android Owner & Shop"],
          security: [{ OwnerBearerAuth: [] }],
          summary: "Get primary shop registration info",
          responses: { "200": { description: "Current shop" } },
        },
        patch: {
          tags: ["Android Owner & Shop"],
          security: [{ OwnerBearerAuth: [] }],
          summary: "Update editable shop registration & QR card fields",
          responses: { "200": { description: "Updated shop" } },
        },
      },
      "/api/v1/sync/push": {
        post: {
          tags: ["Android Owner & Shop"],
          security: [{ OwnerBearerAuth: [] }],
          summary: "Idempotently push local products, customers, bills, udhaar entries, and app settings to Neon DB",
          responses: { "200": { description: "Sync batch applied" } },
        },
      },
      "/api/v1/sync/pull": {
        get: {
          tags: ["Android Owner & Shop"],
          security: [{ OwnerBearerAuth: [] }],
          summary: "Restore or incrementally pull synced products, customers, bills, udhaar ledger, and app settings",
          responses: { "200": { description: "Cloud shop snapshot & records" } },
        },
      },
      // Android Subscription
      "/api/v1/subscription/plans": {
        get: {
          tags: ["Android Subscription & Payment"],
          summary: "Fetch dynamic active subscription plans (₹29/mo, ₹3,000/yr)",
          responses: { "200": { description: "Active plans list" } },
        },
      },
      "/api/v1/subscription/current": {
        get: {
          tags: ["Android Subscription & Payment"],
          security: [{ OwnerBearerAuth: [] }],
          summary: "Retrieve authoritative backend-verified subscription status & policy",
          responses: { "200": { description: "Verified subscription status" } },
        },
      },
      "/api/v1/subscription/validate-coupon": {
        post: {
          tags: ["Android Subscription & Payment"],
          security: [{ OwnerBearerAuth: [] }],
          summary: "Validate coupon code and preview discounted payable amount before checkout",
          responses: { "200": { description: "Validated coupon & discount breakdown" } },
        },
      },
      "/api/v1/subscription/apply-coupon": {
        post: {
          tags: ["Android Subscription & Payment"],
          security: [{ OwnerBearerAuth: [] }],
          summary: "Alias of validate-coupon to preview coupon discount before creating order",
          responses: { "200": { description: "Validated coupon & discount breakdown" } },
        },
      },
      "/api/v1/subscription/create-order": {
        post: {
          tags: ["Android Subscription & Payment"],
          security: [{ OwnerBearerAuth: [] }],
          summary: "Create idempotent Razorpay payment order for plan",
          responses: { "201": { description: "Razorpay order created" } },
        },
      },
      "/api/v1/subscription/verify-payment": {
        post: {
          tags: ["Android Subscription & Payment"],
          security: [{ OwnerBearerAuth: [] }],
          summary: "Verify Razorpay HMAC signature server-side and activate subscription",
          responses: { "200": { description: "Payment verified & subscription activated" } },
        },
      },
      "/api/v1/subscription/payment-history": {
        get: {
          tags: ["Android Subscription & Payment"],
          security: [{ OwnerBearerAuth: [] }],
          summary: "Retrieve owner's subscription payment history",
          responses: { "200": { description: "Payment history" } },
        },
      },
      // Android Devices & Notifications
      "/api/v1/devices/register": {
        post: {
          tags: ["Android Devices & Notifications"],
          security: [{ OwnerBearerAuth: [] }],
          summary: "Register or update Android device installation & FCM token",
          responses: { "200": { description: "Device registered" } },
        },
      },
      "/api/v1/devices/fcm-token": {
        patch: {
          tags: ["Android Devices & Notifications"],
          security: [{ OwnerBearerAuth: [] }],
          summary: "Refresh FCM push registration token for device",
          responses: { "200": { description: "Token refreshed" } },
        },
      },
      "/api/v1/devices/current": {
        delete: {
          tags: ["Android Devices & Notifications"],
          security: [{ OwnerBearerAuth: [] }],
          summary: "Deregister current device & revoke FCM token",
          responses: { "200": { description: "Device deregistered" } },
        },
      },
      "/api/v1/notifications": {
        get: {
          tags: ["Android Devices & Notifications"],
          security: [{ OwnerBearerAuth: [] }],
          summary: "List owner's push notification history & deep-link targets",
          responses: { "200": { description: "Notifications list" } },
        },
      },
      "/api/v1/notifications/{id}/read": {
        patch: {
          tags: ["Android Devices & Notifications"],
          security: [{ OwnerBearerAuth: [] }],
          summary: "Mark notification recipient entry as read",
          responses: { "200": { description: "Marked as read" } },
        },
      },
      // Android Support & Config
      "/api/v1/support/public-ticket": {
        post: {
          tags: ["Android Support & Config"],
          summary: "Create a pre-login support ticket from the Welcome screen (Any issue)",
          responses: { "201": { description: "Pre-login ticket created" } },
        },
      },
      "/api/v1/support/tickets": {
        get: {
          tags: ["Android Support & Config"],
          security: [{ OwnerBearerAuth: [] }],
          summary: "List owner's support tickets",
          responses: { "200": { description: "Tickets list" } },
        },
        post: {
          tags: ["Android Support & Config"],
          security: [{ OwnerBearerAuth: [] }],
          summary: "Create a new support request",
          responses: { "201": { description: "Ticket created" } },
        },
      },
      "/api/v1/support/tickets/{id}": {
        get: {
          tags: ["Android Support & Config"],
          security: [{ OwnerBearerAuth: [] }],
          summary: "Get ticket details and non-internal replies",
          responses: { "200": { description: "Ticket thread" } },
        },
      },
      "/api/v1/support/tickets/{id}/replies": {
        post: {
          tags: ["Android Support & Config"],
          security: [{ OwnerBearerAuth: [] }],
          summary: "Post follow-up reply to support ticket",
          responses: { "201": { description: "Reply added" } },
        },
      },
      "/api/v1/app/config": {
        get: {
          tags: ["Android Support & Config"],
          summary: "Get latest app version, min supported version, update & maintenance config",
          responses: { "200": { description: "App config" } },
        },
      },
      "/api/v1/banners": {
        get: {
          tags: ["Android Support & Config"],
          summary: "List active dashboard promotional banners with resolved image URLs",
          responses: { "200": { description: "Active banners" } },
        },
      },
      "/api/v1/banners/{id}/image": {
        get: {
          tags: ["Android Support & Config"],
          summary: "Serve binary promotional banner image or redirect to image URL",
          responses: { "200": { description: "Image bytes" } },
        },
      },
      "/api/v1/banners/{id}/track": {
        post: {
          tags: ["Android Support & Config"],
          summary: "Record promotional banner impression or click from Android app",
          responses: { "200": { description: "Updated counters" } },
        },
      },
      // Admin Endpoints
      "/api/admin/auth/login": {
        post: { tags: ["Admin Auth"], summary: "Admin login with rate-limiting & failed attempt tracking", responses: { "200": { description: "Session or MFA challenge" } } },
      },
      "/api/admin/auth/logout": {
        post: { tags: ["Admin Auth"], security: [{ AdminCookieAuth: [] }], summary: "Revoke admin session & clear cookies", responses: { "200": { description: "Logged out" } } },
      },
      "/api/admin/auth/refresh": {
        post: { tags: ["Admin Auth"], summary: "Rotate admin refresh cookie", responses: { "200": { description: "Refreshed" } } },
      },
      "/api/admin/auth/mfa/verify": {
        post: { tags: ["Admin Auth"], summary: "Verify TOTP code during admin login", responses: { "200": { description: "Authenticated" } } },
      },
      "/api/admin/email-otp-logs": {
        get: { tags: ["Admin Auth"], security: [{ AdminCookieAuth: [] }], summary: "View masked Twilio Phone OTP verification logs", responses: { "200": { description: "Logs returned" } } },
      },
      "/api/admin/dashboard/overview": {
        get: { tags: ["Admin Dashboard & Analytics"], security: [{ AdminCookieAuth: [] }], summary: "Dashboard KPIs, charts, and recent activity", responses: { "200": { description: "Overview payload" } } },
      },
      "/api/admin/dashboard/analytics": {
        get: { tags: ["Admin Dashboard & Analytics"], security: [{ AdminCookieAuth: [] }], summary: "Filtered platform analytics", responses: { "200": { description: "Analytics payload" } } },
      },
      "/api/admin/owners": {
        get: { tags: ["Admin Owners & Subscriptions"], security: [{ AdminCookieAuth: [] }], summary: "Search, filter, paginate, or export CSV of shop owners", responses: { "200": { description: "Owners list" } } },
      },
      "/api/admin/owners/{id}": {
        get: { tags: ["Admin Owners & Subscriptions"], security: [{ AdminCookieAuth: [] }], summary: "Get full owner details", responses: { "200": { description: "Owner details" } } },
        patch: { tags: ["Admin Owners & Subscriptions"], security: [{ AdminCookieAuth: [] }], summary: "Edit owner & shop profile", responses: { "200": { description: "Updated" } } },
        delete: { tags: ["Admin Owners & Subscriptions"], security: [{ AdminCookieAuth: [] }], summary: "Soft-delete owner account (Super Admin)", responses: { "200": { description: "Deleted" } } },
      },
      "/api/admin/owners/{id}/status": {
        patch: { tags: ["Admin Owners & Subscriptions"], security: [{ AdminCookieAuth: [] }], summary: "Suspend, activate, or deactivate owner", responses: { "200": { description: "Updated status" } } },
      },
      "/api/admin/owners/{id}/activity": {
        get: { tags: ["Admin Owners & Subscriptions"], security: [{ AdminCookieAuth: [] }], summary: "View owner platform activity events", responses: { "200": { description: "Events" } } },
      },
      "/api/admin/owners/{id}/devices": {
        get: { tags: ["Admin Owners & Subscriptions"], security: [{ AdminCookieAuth: [] }], summary: "View registered devices for owner", responses: { "200": { description: "Devices" } } },
      },
      "/api/admin/subscriptions": {
        get: { tags: ["Admin Owners & Subscriptions"], security: [{ AdminCookieAuth: [] }], summary: "List subscriptions & KPIs", responses: { "200": { description: "Subscriptions" } } },
        post: { tags: ["Admin Owners & Subscriptions"], security: [{ AdminCookieAuth: [] }], summary: "Create subscription or free trial", responses: { "201": { description: "Created" } } },
      },
      "/api/admin/subscriptions/{id}": {
        patch: { tags: ["Admin Owners & Subscriptions"], security: [{ AdminCookieAuth: [] }], summary: "Update plan, status, or expiry", responses: { "200": { description: "Updated" } } },
      },
      "/api/admin/subscriptions/{id}/extend": {
        post: { tags: ["Admin Owners & Subscriptions"], security: [{ AdminCookieAuth: [] }], summary: "Extend subscription expiry days", responses: { "200": { description: "Extended" } } },
      },
      "/api/admin/subscriptions/{id}/cancel": {
        post: { tags: ["Admin Owners & Subscriptions"], security: [{ AdminCookieAuth: [] }], summary: "Cancel subscription", responses: { "200": { description: "Cancelled" } } },
      },
      "/api/admin/payments": {
        get: { tags: ["Admin Owners & Subscriptions"], security: [{ AdminCookieAuth: [] }], summary: "List or export Razorpay payment transactions", responses: { "200": { description: "Payments list" } } },
      },
      "/api/admin/payments/{id}": {
        get: { tags: ["Admin Owners & Subscriptions"], security: [{ AdminCookieAuth: [] }], summary: "Get payment transaction details", responses: { "200": { description: "Payment details" } } },
      },
      "/api/admin/payments/{id}/refund": {
        post: { tags: ["Admin Owners & Subscriptions"], security: [{ AdminCookieAuth: [] }], summary: "Process Razorpay refund (Finance/Super Admin)", responses: { "200": { description: "Refund processed" } } },
      },
      "/api/admin/notifications/send": {
        post: { tags: ["Admin Notifications, Devices, Support, Coupons, Logs"], security: [{ AdminCookieAuth: [] }], summary: "Send immediate FCM notification campaign", responses: { "201": { description: "Sent" } } },
      },
      "/api/admin/notifications/schedule": {
        post: { tags: ["Admin Notifications, Devices, Support, Coupons, Logs"], security: [{ AdminCookieAuth: [] }], summary: "Schedule future FCM notification campaign", responses: { "201": { description: "Scheduled" } } },
      },
      "/api/admin/notifications": {
        get: { tags: ["Admin Notifications, Devices, Support, Coupons, Logs"], security: [{ AdminCookieAuth: [] }], summary: "List notification campaigns", responses: { "200": { description: "Campaigns" } } },
      },
      "/api/admin/notifications/{id}": {
        get: { tags: ["Admin Notifications, Devices, Support, Coupons, Logs"], security: [{ AdminCookieAuth: [] }], summary: "Get campaign delivery details", responses: { "200": { description: "Campaign details" } } },
      },
      "/api/admin/devices": {
        get: { tags: ["Admin Notifications, Devices, Support, Coupons, Logs"], security: [{ AdminCookieAuth: [] }], summary: "List all registered devices & token statuses", responses: { "200": { description: "Devices list" } } },
      },
      "/api/admin/devices/{id}": {
        delete: { tags: ["Admin Notifications, Devices, Support, Coupons, Logs"], security: [{ AdminCookieAuth: [] }], summary: "Remove obsolete device registration", responses: { "200": { description: "Removed" } } },
      },
      "/api/admin/support": {
        get: { tags: ["Admin Notifications, Devices, Support, Coupons, Logs"], security: [{ AdminCookieAuth: [] }], summary: "List support tickets", responses: { "200": { description: "Tickets" } } },
      },
      "/api/admin/support/{id}/reply": {
        post: { tags: ["Admin Notifications, Devices, Support, Coupons, Logs"], security: [{ AdminCookieAuth: [] }], summary: "Reply to owner or add internal note", responses: { "201": { description: "Reply posted" } } },
      },
      "/api/admin/support/{id}/status": {
        patch: { tags: ["Admin Notifications, Devices, Support, Coupons, Logs"], security: [{ AdminCookieAuth: [] }], summary: "Update ticket status or priority", responses: { "200": { description: "Updated" } } },
      },
      "/api/admin/coupons": {
        get: { tags: ["Admin Notifications, Devices, Support, Coupons, Logs"], security: [{ AdminCookieAuth: [] }], summary: "List offers & coupons", responses: { "200": { description: "Coupons" } } },
        post: { tags: ["Admin Notifications, Devices, Support, Coupons, Logs"], security: [{ AdminCookieAuth: [] }], summary: "Create offer or coupon", responses: { "201": { description: "Created" } } },
      },
      "/api/admin/coupons/{id}": {
        patch: { tags: ["Admin Notifications, Devices, Support, Coupons, Logs"], security: [{ AdminCookieAuth: [] }], summary: "Update offer or coupon", responses: { "200": { description: "Updated" } } },
      },
      "/api/admin/banners": {
        get: { tags: ["Admin Notifications, Devices, Support, Coupons, Logs"], security: [{ AdminCookieAuth: [] }], summary: "List promotional dashboard banners", responses: { "200": { description: "Banners list" } } },
        post: { tags: ["Admin Notifications, Devices, Support, Coupons, Logs"], security: [{ AdminCookieAuth: [] }], summary: "Create promotional dashboard banner with uploaded or external image", responses: { "201": { description: "Banner created" } } },
      },
      "/api/admin/banners/{id}": {
        patch: { tags: ["Admin Notifications, Devices, Support, Coupons, Logs"], security: [{ AdminCookieAuth: [] }], summary: "Update, pause, or reorder promotional banner", responses: { "200": { description: "Banner updated" } } },
        delete: { tags: ["Admin Notifications, Devices, Support, Coupons, Logs"], security: [{ AdminCookieAuth: [] }], summary: "Soft-delete promotional banner", responses: { "200": { description: "Banner deleted" } } },
      },
      "/api/admin/activity-logs": {
        get: { tags: ["Admin Notifications, Devices, Support, Coupons, Logs"], security: [{ AdminCookieAuth: [] }], summary: "Read immutable admin audit trail", responses: { "200": { description: "Audit logs" } } },
      },
      "/api/webhooks/razorpay": {
        post: { tags: ["Webhooks & Cron"], summary: "Idempotent Razorpay webhook endpoint (HMAC verified)", responses: { "200": { description: "Processed" } } },
      },
      "/api/cron/subscriptions": {
        post: { tags: ["Webhooks & Cron"], security: [{ CronBearerAuth: [] }], summary: "Scheduled expiry reconciliation & scheduled notification dispatch", responses: { "200": { description: "Job summary" } } },
      },
    },
  };
}
