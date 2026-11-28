import crypto from "crypto";
import { eq, and, desc, isNull } from "drizzle-orm";
import { getDb } from "@/server/db";
import {
  otpVerifications,
  shopOwners,
  shops,
  ownerDevices,
  deviceNotificationTokens,
  ownerSessions,
} from "@/server/db/schema";
import {
  generateNumericOtp,
  generateRandomToken,
  sha256,
  signOwnerAccessToken,
} from "@/server/auth/crypto";
import { checkRateLimit } from "@/server/auth/rate-limit";
import { dispatchMobileOtp } from "@/server/integrations/otp";
import { ApiError } from "@/server/auth/guards";
import { recordOwnerActivityEvent } from "./audit";
import { maskEmailAddress } from "./admin-email-otp.service";
import { sendOwnerOtpEmail, sendOwnerWelcomeEmail } from "./owner-email.service";
import {
  getAuthoritativeOwnerSubscription,
  grantInitialTrialIfEligible,
} from "./subscription.service";

export interface DevicePayload {
  deviceIdentifier: string;
  deviceModel: string;
  androidVersion: string;
  appVersion: string;
  appVersionCode?: number;
  fcmToken?: string;
}

function generateOwnerCode(): string {
  const random = crypto.randomInt(100000, 999999);
  return `DX-OWN-${random}`;
}

async function upsertOwnerDevice(ownerId: string, device: DevicePayload | undefined, now: Date) {
  if (!device) return null;
  const db = getDb();

  const [existingDevice] = await db
    .select()
    .from(ownerDevices)
    .where(
      and(
        eq(ownerDevices.ownerId, ownerId),
        eq(ownerDevices.deviceIdentifier, device.deviceIdentifier)
      )
    )
    .limit(1);

  let deviceRow: typeof ownerDevices.$inferSelect;
  if (existingDevice) {
    const [updatedDev] = await db
      .update(ownerDevices)
      .set({
        deviceModel: device.deviceModel,
        androidVersion: device.androidVersion,
        appVersion: device.appVersion,
        appVersionCode: device.appVersionCode ?? existingDevice.appVersionCode,
        lastActiveAt: now,
        lastSyncAt: now,
        isActive: true,
        deletedAt: null,
        updatedAt: now,
      })
      .where(eq(ownerDevices.id, existingDevice.id))
      .returning();
    deviceRow = updatedDev;
  } else {
    const [createdDev] = await db
      .insert(ownerDevices)
      .values({
        ownerId,
        deviceIdentifier: device.deviceIdentifier,
        deviceModel: device.deviceModel,
        androidVersion: device.androidVersion,
        appVersion: device.appVersion,
        appVersionCode: device.appVersionCode ?? null,
        registeredAt: now,
        lastActiveAt: now,
        lastSyncAt: now,
        isActive: true,
      })
      .returning();
    deviceRow = createdDev;
  }

  if (device.fcmToken) {
    await db
      .insert(deviceNotificationTokens)
      .values({
        deviceId: deviceRow.id,
        ownerId,
        fcmToken: device.fcmToken,
        tokenStatus: "active",
        lastRefreshedAt: now,
      })
      .onConflictDoUpdate({
        target: deviceNotificationTokens.deviceId,
        set: {
          fcmToken: device.fcmToken,
          tokenStatus: "active",
          lastRefreshedAt: now,
          lastDeliveryError: null,
          updatedAt: now,
        },
      });
  }

  return deviceRow;
}

async function finalizeOwnerAuthSession(params: {
  owner: typeof shopOwners.$inferSelect;
  isNewOwner: boolean;
  device?: DevicePayload;
  authChannelLabel: string;
  ipAddress: string;
  now: Date;
}) {
  const db = getDb();
  const { owner, isNewOwner, now } = params;
  const deviceRow = await upsertOwnerDevice(owner.id, params.device, now);

  const accessToken = await signOwnerAccessToken({
    sub: owner.id,
    ownerCode: owner.ownerCode,
    mobile: owner.fullMobile ?? owner.email ?? owner.id,
    deviceId: deviceRow?.id,
  });

  const refreshToken = generateRandomToken(36);
  const refreshExpires = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

  await db.insert(ownerSessions).values({
    ownerId: owner.id,
    deviceId: deviceRow?.id ?? null,
    refreshTokenHash: sha256(refreshToken),
    expiresAt: refreshExpires,
  });

  await recordOwnerActivityEvent({
    ownerId: owner.id,
    eventType: "login_success",
    description: `Authenticated via ${params.authChannelLabel}${deviceRow ? ` on ${deviceRow.deviceModel}` : ""}`,
    ipAddress: params.ipAddress,
  });

  if (isNewOwner && owner.email) {
    void sendOwnerWelcomeEmail({
      to: owner.email,
      ownerName: owner.fullName || "Shop Owner",
      ownerCode: owner.ownerCode,
      ownerId: owner.id,
    });
  }

  const [shop] = await db
    .select()
    .from(shops)
    .where(and(eq(shops.ownerId, owner.id), isNull(shops.deletedAt)))
    .limit(1);

  const subscription = await getAuthoritativeOwnerSubscription(owner.id);

  return {
    isNewOwner,
    needsShopOnboarding: !shop,
    tokens: {
      accessToken,
      refreshToken,
      tokenType: "Bearer",
      expiresInSeconds: 3600,
    },
    owner: {
      id: owner.id,
      ownerCode: owner.ownerCode,
      fullName: owner.fullName,
      countryCode: owner.countryCode,
      mobileNumber: owner.mobileNumber,
      fullMobile: owner.fullMobile,
      email: owner.email,
      emailVerified: owner.emailVerified,
      accountStatus: owner.accountStatus,
      verificationStatus: owner.verificationStatus,
      registeredAt: owner.registeredAt.toISOString(),
    },
    shop: shop ?? null,
    subscription,
  };
}

export async function sendOwnerOtp(params: {
  countryCode: string;
  mobileNumber: string;
  isResend?: boolean;
  ipAddress: string;
}) {
  const fullMobile = `${params.countryCode}${params.mobileNumber}`;

  const mobileLimit = checkRateLimit(`otp:mobile:${fullMobile}`, 5, 10 * 60 * 1000);
  if (!mobileLimit.allowed) {
    throw new ApiError(
      429,
      "OTP_RATE_LIMITED",
      `Too many OTP requests for this mobile number. Try again in ${mobileLimit.retryAfterSeconds}s.`
    );
  }

  const ipLimit = checkRateLimit(`otp:ip:${params.ipAddress}`, 15, 10 * 60 * 1000);
  if (!ipLimit.allowed) {
    throw new ApiError(
      429,
      "IP_RATE_LIMITED",
      `Too many requests from this IP. Try again in ${ipLimit.retryAfterSeconds}s.`
    );
  }

  const db = getDb();
  const [latestOtp] = await db
    .select()
    .from(otpVerifications)
    .where(
      and(
        eq(otpVerifications.channel, "mobile"),
        eq(otpVerifications.fullMobile, fullMobile),
        isNull(otpVerifications.verifiedAt)
      )
    )
    .orderBy(desc(otpVerifications.createdAt))
    .limit(1);

  if (latestOtp) {
    const elapsedMs = Date.now() - latestOtp.createdAt.getTime();
    if (elapsedMs < 30_000) {
      const waitSeconds = Math.ceil((30_000 - elapsedMs) / 1000);
      throw new ApiError(
        429,
        "OTP_RESEND_COOLDOWN",
        `Please wait ${waitSeconds}s before requesting a new OTP.`
      );
    }
  }

  const otp = generateNumericOtp(6);
  const otpHash = sha256(`${fullMobile}:${otp}`);
  const expiresAt = new Date(Date.now() + 5 * 60 * 1000);

  const [record] = await db
    .insert(otpVerifications)
    .values({
      channel: "mobile",
      countryCode: params.countryCode,
      mobileNumber: params.mobileNumber,
      fullMobile,
      email: null,
      otpHash,
      purpose: "owner_auth",
      attempts: 0,
      maxAttempts: 5,
      resendCount: params.isResend && latestOtp ? latestOtp.resendCount + 1 : 0,
      expiresAt,
      ipAddress: params.ipAddress,
    })
    .returning();

  const dispatchResult = await dispatchMobileOtp({
    countryCode: params.countryCode,
    mobileNumber: params.mobileNumber,
    fullMobile,
    otp,
  });

  return {
    verificationId: record.id,
    channel: "mobile",
    fullMobile,
    expiresInSeconds: 300,
    resendAvailableInSeconds: 30,
    provider: dispatchResult.provider,
  };
}

export async function verifyOwnerOtpAndCreateSession(params: {
  countryCode: string;
  mobileNumber: string;
  otp: string;
  ownerName?: string;
  device?: DevicePayload;
  ipAddress: string;
}) {
  const fullMobile = `${params.countryCode}${params.mobileNumber}`;
  const db = getDb();
  const now = new Date();

  const [otpRecord] = await db
    .select()
    .from(otpVerifications)
    .where(
      and(
        eq(otpVerifications.channel, "mobile"),
        eq(otpVerifications.fullMobile, fullMobile),
        isNull(otpVerifications.verifiedAt)
      )
    )
    .orderBy(desc(otpVerifications.createdAt))
    .limit(1);

  if (!otpRecord) {
    throw new ApiError(400, "OTP_NOT_FOUND", "No pending OTP found. Please request a new OTP.");
  }

  if (otpRecord.expiresAt.getTime() <= now.getTime()) {
    throw new ApiError(400, "OTP_EXPIRED", "OTP has expired. Please request a new OTP.");
  }

  if (otpRecord.attempts >= otpRecord.maxAttempts) {
    throw new ApiError(
      429,
      "OTP_MAX_ATTEMPTS",
      "Maximum OTP verification attempts exceeded. Please request a new OTP."
    );
  }

  const submittedHash = sha256(`${fullMobile}:${params.otp.trim()}`);
  const match = crypto.timingSafeEqual(
    Buffer.from(submittedHash, "utf8"),
    Buffer.from(otpRecord.otpHash, "utf8")
  );

  if (!match) {
    await db
      .update(otpVerifications)
      .set({ attempts: otpRecord.attempts + 1 })
      .where(eq(otpVerifications.id, otpRecord.id));

    const remaining = Math.max(0, otpRecord.maxAttempts - (otpRecord.attempts + 1));
    throw new ApiError(
      400,
      "INVALID_OTP",
      `Invalid OTP code. ${remaining} attempt${remaining === 1 ? "" : "s"} remaining.`
    );
  }

  await db
    .update(otpVerifications)
    .set({ verifiedAt: now })
    .where(eq(otpVerifications.id, otpRecord.id));

  let [owner] = await db
    .select()
    .from(shopOwners)
    .where(eq(shopOwners.fullMobile, fullMobile))
    .limit(1);

  let isNewOwner = false;

  if (owner && owner.deletedAt) {
    throw new ApiError(403, "ACCOUNT_DELETED", "This owner account was deleted. Contact support.");
  }

  if (!owner) {
    isNewOwner = true;
    const [created] = await db
      .insert(shopOwners)
      .values({
        ownerCode: generateOwnerCode(),
        fullName: params.ownerName?.trim() || "Shop Owner",
        countryCode: params.countryCode,
        mobileNumber: params.mobileNumber,
        fullMobile,
        accountStatus: "active",
        verificationStatus: "verified",
        lastLoginAt: now,
        lastActiveAt: now,
        registeredAt: now,
      })
      .returning();
    owner = created;

    await grantInitialTrialIfEligible(owner.id);

    await recordOwnerActivityEvent({
      ownerId: owner.id,
      eventType: "owner_registered",
      description: `New shop owner registered via mobile OTP (${fullMobile})`,
      ipAddress: params.ipAddress,
    });
  } else {
    if (owner.accountStatus === "deactivated") {
      throw new ApiError(403, "ACCOUNT_DEACTIVATED", "Account has been deactivated.");
    }
    const [updated] = await db
      .update(shopOwners)
      .set({
        verificationStatus: "verified",
        lastLoginAt: now,
        lastActiveAt: now,
        ...(params.ownerName && (!owner.fullName || owner.fullName === "Shop Owner")
          ? { fullName: params.ownerName.trim() }
          : {}),
        updatedAt: now,
      })
      .where(eq(shopOwners.id, owner.id))
      .returning();
    owner = updated;
  }

  return finalizeOwnerAuthSession({
    owner,
    isNewOwner,
    device: params.device,
    authChannelLabel: "mobile OTP",
    ipAddress: params.ipAddress,
    now,
  });
}

export async function sendOwnerEmailOtp(params: {
  email: string;
  purpose?: "owner_email_auth" | "owner_email_verify";
  isResend?: boolean;
  ipAddress: string;
  ownerId?: string | null;
}) {
  const normalizedEmail = params.email.toLowerCase().trim();
  const purpose = params.purpose ?? "owner_email_auth";

  const emailLimit = checkRateLimit(`otp:email:${normalizedEmail}`, 6, 10 * 60 * 1000);
  if (!emailLimit.allowed) {
    throw new ApiError(
      429,
      "OTP_RATE_LIMITED",
      `Too many OTP requests for this email. Try again in ${emailLimit.retryAfterSeconds}s.`
    );
  }

  const ipLimit = checkRateLimit(`otp:ip:${params.ipAddress}`, 20, 10 * 60 * 1000);
  if (!ipLimit.allowed) {
    throw new ApiError(
      429,
      "IP_RATE_LIMITED",
      `Too many requests from this IP. Try again in ${ipLimit.retryAfterSeconds}s.`
    );
  }

  const db = getDb();
  const [latestOtp] = await db
    .select()
    .from(otpVerifications)
    .where(
      and(
        eq(otpVerifications.channel, "email"),
        eq(otpVerifications.email, normalizedEmail),
        eq(otpVerifications.purpose, purpose),
        isNull(otpVerifications.verifiedAt)
      )
    )
    .orderBy(desc(otpVerifications.createdAt))
    .limit(1);

  if (latestOtp) {
    const elapsedMs = Date.now() - latestOtp.createdAt.getTime();
    if (elapsedMs < 30_000) {
      const waitSeconds = Math.ceil((30_000 - elapsedMs) / 1000);
      throw new ApiError(
        429,
        "OTP_RESEND_COOLDOWN",
        `Please wait ${waitSeconds}s before requesting another Email OTP.`
      );
    }
  }

  const otp = generateNumericOtp(6);
  const otpHash = sha256(`email:${purpose}:${normalizedEmail}:${otp}`);
  const expiresAt = new Date(Date.now() + 5 * 60 * 1000);

  const [record] = await db
    .insert(otpVerifications)
    .values({
      channel: "email",
      countryCode: "+91",
      mobileNumber: null,
      fullMobile: null,
      email: normalizedEmail,
      otpHash,
      purpose,
      attempts: 0,
      maxAttempts: 5,
      resendCount: params.isResend && latestOtp ? latestOtp.resendCount + 1 : 0,
      expiresAt,
      ipAddress: params.ipAddress,
    })
    .returning();

  let mailResult: { sent: boolean; provider: string; messageId?: string };
  try {
    mailResult = await sendOwnerOtpEmail({
      to: normalizedEmail,
      otp,
      purpose,
      ownerId: params.ownerId ?? null,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to send Email OTP";
    throw new ApiError(502, "EMAIL_DELIVERY_FAILED", `Could not deliver OTP email: ${msg}`);
  }

  if (!mailResult.sent) {
    throw new ApiError(502, "EMAIL_DELIVERY_FAILED", "SMTP service failed to send OTP email.");
  }

  return {
    verificationId: record.id,
    channel: "email",
    email: normalizedEmail,
    maskedEmail: maskEmailAddress(normalizedEmail),
    expiresInSeconds: 300,
    resendAvailableInSeconds: 30,
    provider: mailResult.provider,
  };
}

async function assertValidEmailOtp(params: {
  email: string;
  otp: string;
  purpose: "owner_email_auth" | "owner_email_verify";
}) {
  const normalizedEmail = params.email.toLowerCase().trim();
  const db = getDb();
  const now = new Date();

  const [otpRecord] = await db
    .select()
    .from(otpVerifications)
    .where(
      and(
        eq(otpVerifications.channel, "email"),
        eq(otpVerifications.email, normalizedEmail),
        eq(otpVerifications.purpose, params.purpose),
        isNull(otpVerifications.verifiedAt)
      )
    )
    .orderBy(desc(otpVerifications.createdAt))
    .limit(1);

  if (!otpRecord) {
    throw new ApiError(400, "OTP_NOT_FOUND", "No pending Email OTP found. Please request a new code.");
  }

  if (otpRecord.expiresAt.getTime() <= now.getTime()) {
    throw new ApiError(400, "OTP_EXPIRED", "Email OTP has expired. Please request a new code.");
  }

  if (otpRecord.attempts >= otpRecord.maxAttempts) {
    throw new ApiError(
      429,
      "OTP_MAX_ATTEMPTS",
      "Maximum Email OTP verification attempts exceeded. Please request a new code."
    );
  }

  const submittedHash = sha256(`email:${params.purpose}:${normalizedEmail}:${params.otp.trim()}`);
  const match = crypto.timingSafeEqual(
    Buffer.from(submittedHash, "utf8"),
    Buffer.from(otpRecord.otpHash, "utf8")
  );

  if (!match) {
    await db
      .update(otpVerifications)
      .set({ attempts: otpRecord.attempts + 1 })
      .where(eq(otpVerifications.id, otpRecord.id));

    const remaining = Math.max(0, otpRecord.maxAttempts - (otpRecord.attempts + 1));
    throw new ApiError(
      400,
      "INVALID_OTP",
      `Invalid Email OTP code. ${remaining} attempt${remaining === 1 ? "" : "s"} remaining.`
    );
  }

  await db
    .update(otpVerifications)
    .set({ verifiedAt: now })
    .where(eq(otpVerifications.id, otpRecord.id));

  return { normalizedEmail, now };
}

export async function verifyOwnerEmailOtpAndCreateSession(params: {
  email: string;
  otp: string;
  ownerName?: string;
  device?: DevicePayload;
  ipAddress: string;
}) {
  const { normalizedEmail, now } = await assertValidEmailOtp({
    email: params.email,
    otp: params.otp,
    purpose: "owner_email_auth",
  });

  const db = getDb();

  let [owner] = await db
    .select()
    .from(shopOwners)
    .where(eq(shopOwners.email, normalizedEmail))
    .limit(1);

  let isNewOwner = false;

  if (owner && owner.deletedAt) {
    throw new ApiError(403, "ACCOUNT_DELETED", "This owner account was deleted. Contact support.");
  }

  if (!owner) {
    isNewOwner = true;
    const defaultName =
      params.ownerName?.trim() ||
      normalizedEmail.split("@")[0].replace(/[._-]+/g, " ").trim() ||
      "Shop Owner";

    const [created] = await db
      .insert(shopOwners)
      .values({
        ownerCode: generateOwnerCode(),
        fullName: defaultName,
        countryCode: "+91",
        mobileNumber: null,
        fullMobile: null,
        email: normalizedEmail,
        emailVerified: true,
        accountStatus: "active",
        verificationStatus: "verified",
        lastLoginAt: now,
        lastActiveAt: now,
        registeredAt: now,
      })
      .returning();
    owner = created;

    await grantInitialTrialIfEligible(owner.id);

    await recordOwnerActivityEvent({
      ownerId: owner.id,
      eventType: "owner_registered",
      description: `New shop owner registered via Email OTP (${normalizedEmail})`,
      ipAddress: params.ipAddress,
    });
  } else {
    if (owner.accountStatus === "deactivated") {
      throw new ApiError(403, "ACCOUNT_DEACTIVATED", "Account has been deactivated.");
    }
    const [updated] = await db
      .update(shopOwners)
      .set({
        emailVerified: true,
        verificationStatus: "verified",
        lastLoginAt: now,
        lastActiveAt: now,
        ...(params.ownerName && (!owner.fullName || owner.fullName === "Shop Owner")
          ? { fullName: params.ownerName.trim() }
          : {}),
        updatedAt: now,
      })
      .where(eq(shopOwners.id, owner.id))
      .returning();
    owner = updated;
  }

  return finalizeOwnerAuthSession({
    owner,
    isNewOwner,
    device: params.device,
    authChannelLabel: "email OTP",
    ipAddress: params.ipAddress,
    now,
  });
}

export async function verifyOwnerEmailForAccount(params: {
  ownerId: string;
  email: string;
  otp: string;
  ipAddress: string;
}) {
  const { normalizedEmail, now } = await assertValidEmailOtp({
    email: params.email,
    otp: params.otp,
    purpose: "owner_email_verify",
  });

  const db = getDb();

  const [conflict] = await db
    .select({ id: shopOwners.id })
    .from(shopOwners)
    .where(eq(shopOwners.email, normalizedEmail))
    .limit(1);

  if (conflict && conflict.id !== params.ownerId) {
    throw new ApiError(
      409,
      "EMAIL_IN_USE",
      "This email address is already linked to another DukaanX owner account."
    );
  }

  const [updated] = await db
    .update(shopOwners)
    .set({
      email: normalizedEmail,
      emailVerified: true,
      verificationStatus: "verified",
      lastActiveAt: now,
      updatedAt: now,
    })
    .where(eq(shopOwners.id, params.ownerId))
    .returning();

  if (!updated) {
    throw new ApiError(404, "OWNER_NOT_FOUND", "Owner account not found");
  }

  await recordOwnerActivityEvent({
    ownerId: updated.id,
    eventType: "email_verified",
    description: `Verified owner email address (${normalizedEmail})`,
    ipAddress: params.ipAddress,
  });

  return {
    ownerId: updated.id,
    email: updated.email,
    emailVerified: updated.emailVerified,
    verificationStatus: updated.verificationStatus,
  };
}

export async function refreshOwnerAuthSession(refreshToken: string) {
  const db = getDb();
  const now = new Date();
  const tokenHash = sha256(refreshToken);

  const [session] = await db
    .select()
    .from(ownerSessions)
    .where(and(eq(ownerSessions.refreshTokenHash, tokenHash), isNull(ownerSessions.revokedAt)))
    .limit(1);

  if (!session || session.expiresAt.getTime() <= now.getTime()) {
    throw new ApiError(401, "INVALID_REFRESH_TOKEN", "Session expired or invalid. Please log in again.");
  }

  const [owner] = await db
    .select()
    .from(shopOwners)
    .where(and(eq(shopOwners.id, session.ownerId), isNull(shopOwners.deletedAt)))
    .limit(1);

  if (!owner || owner.accountStatus === "deactivated") {
    throw new ApiError(403, "ACCOUNT_UNAVAILABLE", "Owner account is no longer active");
  }

  const newRefreshToken = generateRandomToken(36);
  const newExpires = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);

  await db
    .update(ownerSessions)
    .set({ revokedAt: now })
    .where(eq(ownerSessions.id, session.id));

  await db.insert(ownerSessions).values({
    ownerId: owner.id,
    deviceId: session.deviceId,
    refreshTokenHash: sha256(newRefreshToken),
    expiresAt: newExpires,
  });

  await db
    .update(shopOwners)
    .set({ lastActiveAt: now, updatedAt: now })
    .where(eq(shopOwners.id, owner.id));

  const accessToken = await signOwnerAccessToken({
    sub: owner.id,
    ownerCode: owner.ownerCode,
    mobile: owner.fullMobile ?? owner.email ?? owner.id,
    deviceId: session.deviceId ?? undefined,
  });

  return {
    accessToken,
    refreshToken: newRefreshToken,
    tokenType: "Bearer",
    expiresInSeconds: 3600,
  };
}
