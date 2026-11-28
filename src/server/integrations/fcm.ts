import admin from "firebase-admin";

let initialized = false;

export function getFcmConfigStatus() {
  const hasJson = Boolean(process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim());
  const hasSplit = Boolean(
    process.env.FIREBASE_PROJECT_ID?.trim() &&
      process.env.FIREBASE_CLIENT_EMAIL?.trim() &&
      process.env.FIREBASE_PRIVATE_KEY?.trim()
  );

  return {
    configured: hasJson || hasSplit,
    projectId: process.env.FIREBASE_PROJECT_ID?.trim() || null,
  };
}

function getMessaging(): admin.messaging.Messaging | null {
  const status = getFcmConfigStatus();
  if (!status.configured) return null;

  if (!initialized && admin.apps.length === 0) {
    if (process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim()) {
      const parsed = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON);
      admin.initializeApp({
        credential: admin.credential.cert(parsed),
      });
    } else {
      admin.initializeApp({
        credential: admin.credential.cert({
          projectId: process.env.FIREBASE_PROJECT_ID!.trim(),
          clientEmail: process.env.FIREBASE_CLIENT_EMAIL!.trim(),
          privateKey: process.env.FIREBASE_PRIVATE_KEY!.replace(/\\n/g, "\n"),
        }),
      });
    }
    initialized = true;
  }

  return admin.messaging();
}

export interface FcmSendPayload {
  tokens: string[];
  title: string;
  body: string;
  imageUrl?: string | null;
  data: Record<string, string>;
}

export interface FcmTokenResult {
  token: string;
  success: boolean;
  messageId?: string;
  errorCode?: string;
  errorMessage?: string;
  isUnregisteredToken?: boolean;
}

export async function sendFcmMulticast(payload: FcmSendPayload): Promise<{
  providerConfigured: boolean;
  results: FcmTokenResult[];
}> {
  if (payload.tokens.length === 0) {
    return { providerConfigured: getFcmConfigStatus().configured, results: [] };
  }

  const messaging = getMessaging();
  if (!messaging) {
    // When FCM credentials are absent, record explicit delivery outcome without crashing dev workflow
    return {
      providerConfigured: false,
      results: payload.tokens.map((token) => ({
        token,
        success: process.env.NODE_ENV !== "production",
        messageId: process.env.NODE_ENV !== "production" ? `dev-fcm-${Date.now()}` : undefined,
        errorCode: process.env.NODE_ENV === "production" ? "FCM_NOT_CONFIGURED" : undefined,
        errorMessage:
          process.env.NODE_ENV === "production"
            ? "Firebase Admin credentials are not configured"
            : "Simulated delivery (FCM credentials not set in development)",
      })),
    };
  }

  const results: FcmTokenResult[] = [];
  // Firebase multicast limit is 500 tokens per call
  for (let i = 0; i < payload.tokens.length; i += 500) {
    const batch = payload.tokens.slice(i, i + 500);
    const response = await messaging.sendEachForMulticast({
      tokens: batch,
      notification: {
        title: payload.title,
        body: payload.body,
        ...(payload.imageUrl ? { imageUrl: payload.imageUrl } : {}),
      },
      data: payload.data,
      android: {
        priority: "high",
        notification: {
          channelId: "dukaanx_platform_alerts",
          color: "#A3F45B",
        },
      },
    });

    response.responses.forEach((resp, idx) => {
      const token = batch[idx];
      if (resp.success) {
        results.push({
          token,
          success: true,
          messageId: resp.messageId,
        });
      } else {
        const code = resp.error?.code || "FCM_SEND_ERROR";
        const isUnregistered =
          code === "messaging/registration-token-not-registered" ||
          code === "messaging/invalid-registration-token";
        results.push({
          token,
          success: false,
          errorCode: code,
          errorMessage: resp.error?.message || "Failed to deliver push message",
          isUnregisteredToken: isUnregistered,
        });
      }
    });
  }

  return { providerConfigured: true, results };
}
