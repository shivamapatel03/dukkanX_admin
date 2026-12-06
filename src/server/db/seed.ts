import { config } from "dotenv";
import { eq } from "drizzle-orm";

config({ path: ".env.local" });
config();
import { getDb } from "./index";
import {
  adminRoles,
  adminPermissions,
  adminUsers,
  subscriptionPlans,
  appConfigurations,
} from "./schema";
import {
  ADMIN_ROLE_SLUGS,
  DEFAULT_ROLE_DEFINITIONS,
} from "../auth/permissions";
import { hashPassword } from "../auth/crypto";

async function seed() {
  const db = getDb();
  console.log("[DukaanX Seed] Starting platform bootstrap seed...");

  // 1. Seed Roles & Permissions
  const roleMap = new Map<string, string>();
  for (const slug of ADMIN_ROLE_SLUGS) {
    const def = DEFAULT_ROLE_DEFINITIONS[slug];
    const [existing] = await db
      .select()
      .from(adminRoles)
      .where(eq(adminRoles.slug, slug))
      .limit(1);

    let roleId: string;
    if (existing) {
      roleId = existing.id;
    } else {
      const [inserted] = await db
        .insert(adminRoles)
        .values({
          slug,
          name: def.name,
          description: def.description,
          isSystem: true,
        })
        .returning();
      roleId = inserted.id;
    }
    roleMap.set(slug, roleId);

    // Ensure default permissions exist
    for (const perm of def.permissions) {
      await db
        .insert(adminPermissions)
        .values({ roleId, permission: perm })
        .onConflictDoNothing();
    }
  }
  console.log("[DukaanX Seed] Admin roles and permissions verified.");

  // 2. Seed initial Super Admin account (strictly private, env-driven)
  const adminEmail = (process.env.SEED_SUPER_ADMIN_EMAIL || "admin@dukaanx.in").toLowerCase().trim();
  const adminName = process.env.SEED_SUPER_ADMIN_NAME || "DukaanX Super Admin";
  const adminPassword = process.env.SEED_SUPER_ADMIN_PASSWORD || "ChangeMeNow!2026";
  const superRoleId = roleMap.get("super_admin")!;

  const [existingAdmin] = await db
    .select()
    .from(adminUsers)
    .where(eq(adminUsers.email, adminEmail))
    .limit(1);

  if (!existingAdmin) {
    const passwordHash = await hashPassword(adminPassword);
    await db.insert(adminUsers).values({
      email: adminEmail,
      fullName: adminName,
      passwordHash,
      roleId: superRoleId,
      isActive: true,
      mfaEnabled: false,
    });
    console.log(`[DukaanX Seed] Created initial Super Admin (${adminEmail}). Please change password immediately.`);
  } else {
    console.log(`[DukaanX Seed] Super Admin (${adminEmail}) already exists.`);
  }

  // 3. Seed Initial Subscription Plans: Monthly ₹29/month, Yearly ₹3,000/year
  const initialPlans = [
    {
      code: "monthly",
      name: "Monthly Plan",
      description: "Flexible monthly platform subscription for DukaanX retail shop owners.",
      billingCycle: "monthly" as const,
      durationDays: 30,
      priceInPaise: 2900, // ₹29.00
      currency: "INR",
      trialDays: 14,
      features: [
        "Offline-first POS & GST billing on Android",
        "Barcode scanning & local inventory control",
        "Priority platform support tickets",
        "Automated subscription status & push alerts",
      ],
      isActive: true,
      sortOrder: 1,
    },
    {
      code: "yearly",
      name: "Yearly Plan",
      description: "Annual DukaanX business plan with full platform access and support.",
      billingCycle: "yearly" as const,
      durationDays: 365,
      priceInPaise: 300000, // ₹3,000.00
      currency: "INR",
      trialDays: 14,
      features: [
        "Everything in Monthly Plan for 12 months",
        "Multi-device registration support",
        "Priority WhatsApp & in-app ticket response",
        "Early access to new DukaanX features",
      ],
      isActive: true,
      sortOrder: 2,
    },
  ];

  for (const plan of initialPlans) {
    await db
      .insert(subscriptionPlans)
      .values(plan)
      .onConflictDoNothing({ target: subscriptionPlans.code });
  }
  console.log("[DukaanX Seed] Initial subscription plans (₹29/mo, ₹3,000/yr) verified.");

  // 4. Seed Default App Configuration
  await db
    .insert(appConfigurations)
    .values({
      configKey: "default",
      latestAppVersion: "1.0.0",
      latestVersionCode: 1,
      minSupportedVersion: "1.0.0",
      minSupportedVersionCode: 1,
      forceUpdate: false,
      updateAvailable: false,
      updateMessage: "Keep DukaanX updated for the latest billing and security improvements.",
      maintenanceMode: false,
      maintenanceNotice: "",
      playStoreUrl: "",
      supportEmail: "support@dukaanx.in",
      supportPhone: "+91 80000 00000",
    })
    .onConflictDoNothing({ target: appConfigurations.configKey });

  console.log("[DukaanX Seed] Default app configuration verified.");
  console.log("[DukaanX Seed] Bootstrap complete.");
}

seed().catch((err) => {
  console.error("[DukaanX Seed] Failed:", err);
  process.exit(1);
});
