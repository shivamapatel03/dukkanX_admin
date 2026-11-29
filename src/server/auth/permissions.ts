export const ALL_PERMISSIONS = [
  "overview.read",
  "owners.read",
  "owners.write",
  "owners.status",
  "owners.delete",
  "subscriptions.read",
  "subscriptions.write",
  "payments.read",
  "payments.refund",
  "notifications.read",
  "notifications.send",
  "devices.read",
  "devices.delete",
  "support.read",
  "support.write",
  "coupons.read",
  "coupons.write",
  "banners.read",
  "banners.write",
  "analytics.read",
  "logs.read",
  "settings.read",
  "settings.write",
  "admins.manage",
] as const;

export type AdminPermission = (typeof ALL_PERMISSIONS)[number];

export const ADMIN_ROLE_SLUGS = [
  "super_admin",
  "support_admin",
  "finance_admin",
  "marketing_admin",
] as const;

export type AdminRoleSlug = (typeof ADMIN_ROLE_SLUGS)[number];

export const DEFAULT_ROLE_DEFINITIONS: Record<
  AdminRoleSlug,
  { name: string; description: string; permissions: AdminPermission[] }
> = {
  super_admin: {
    name: "Super Admin",
    description: "Full platform control including admin management, refunds, and system settings.",
    permissions: [...ALL_PERMISSIONS],
  },
  support_admin: {
    name: "Support Admin",
    description: "Manages shop owner profiles, account verification/suspension, devices, and support tickets.",
    permissions: [
      "overview.read",
      "owners.read",
      "owners.write",
      "owners.status",
      "devices.read",
      "support.read",
      "support.write",
      "notifications.read",
      "banners.read",
      "logs.read",
      "settings.read",
    ],
  },
  finance_admin: {
    name: "Finance Admin",
    description: "Manages subscriptions, Razorpay transactions, refunds, coupons, and financial analytics.",
    permissions: [
      "overview.read",
      "owners.read",
      "subscriptions.read",
      "subscriptions.write",
      "payments.read",
      "payments.refund",
      "coupons.read",
      "coupons.write",
      "banners.read",
      "analytics.read",
      "logs.read",
      "settings.read",
    ],
  },
  marketing_admin: {
    name: "Marketing Admin",
    description: "Manages FCM notification campaigns, audience targeting, promotional banners, coupons, and analytics.",
    permissions: [
      "overview.read",
      "owners.read",
      "notifications.read",
      "notifications.send",
      "coupons.read",
      "coupons.write",
      "banners.read",
      "banners.write",
      "analytics.read",
      "settings.read",
    ],
  },
};

export function hasPermission(
  roleSlug: string,
  permissions: readonly string[],
  required: AdminPermission
): boolean {
  if (roleSlug === "super_admin") return true;
  return permissions.includes(required);
}
