import nodemailer from "nodemailer";
import { getDb, isDatabaseConfigured } from "@/server/db";
import { emailDeliveryLogs } from "@/server/db/schema";

export function getEmailConfigStatus() {
  const host = process.env.SMTP_HOST?.trim();
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS?.trim();
  return {
    configured: Boolean(host && user && pass),
    hasPasswordOnly: Boolean(host && pass && !user),
    host: host || null,
    user: user || null,
    from: process.env.SMTP_FROM || "DukaanX <no-reply@dukaanx.in>",
  };
}

async function logEmailDelivery(entry: {
  recipientEmail: string;
  subject: string;
  purpose: string;
  provider: string;
  status: "sent" | "failed";
  messageId?: string;
  errorMessage?: string;
  adminUserId?: string | null;
  ownerId?: string | null;
}) {
  if (!isDatabaseConfigured()) return;
  try {
    const db = getDb();
    await db.insert(emailDeliveryLogs).values({
      recipientEmail: entry.recipientEmail,
      subject: entry.subject,
      purpose: entry.purpose,
      provider: entry.provider,
      status: entry.status,
      messageId: entry.messageId ?? null,
      errorMessage: entry.errorMessage ?? null,
      adminUserId: entry.adminUserId ?? null,
      ownerId: entry.ownerId ?? null,
    });
  } catch (err) {
    console.error("[DukaanX Email Log] Failed to store email log:", err);
  }
}

export async function sendTransactionalEmail(params: {
  to: string;
  subject: string;
  text: string;
  html?: string;
  purpose?: string;
  adminUserId?: string | null;
  ownerId?: string | null;
}): Promise<{ sent: boolean; provider: string; messageId?: string }> {
  const cfg = getEmailConfigStatus();
  const purpose = params.purpose || "transactional";

  if (!cfg.configured) {
    if (process.env.NODE_ENV !== "production") {
      const msgId = `dev-email-${Date.now()}`;
      console.info(
        `[DukaanX DEV EMAIL (${purpose})] To: ${params.to} | Subject: ${params.subject}\n${params.text}`
      );
      await logEmailDelivery({
        recipientEmail: params.to,
        subject: params.subject,
        purpose,
        provider: "console-dev",
        status: "sent",
        messageId: msgId,
        adminUserId: params.adminUserId,
        ownerId: params.ownerId,
      });
      return { sent: true, provider: "console-dev", messageId: msgId };
    }

    await logEmailDelivery({
      recipientEmail: params.to,
      subject: params.subject,
      purpose,
      provider: "smtp",
      status: "failed",
      errorMessage: "SMTP_HOST, SMTP_USER, or SMTP_PASS is not configured",
      adminUserId: params.adminUserId,
      ownerId: params.ownerId,
    });
    return { sent: false, provider: "smtp" };
  }

  try {
    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST!.trim(),
      port: Number(process.env.SMTP_PORT || 587),
      secure: process.env.SMTP_SECURE === "true",
      auth: {
        user: process.env.SMTP_USER!.trim(),
        pass: process.env.SMTP_PASS!.trim(),
      },
    });

    const info = await transporter.sendMail({
      from: cfg.from,
      to: params.to,
      subject: params.subject,
      text: params.text,
      html: params.html,
    });

    await logEmailDelivery({
      recipientEmail: params.to,
      subject: params.subject,
      purpose,
      provider: "smtp",
      status: "sent",
      messageId: info.messageId,
      adminUserId: params.adminUserId,
      ownerId: params.ownerId,
    });

    return { sent: true, provider: "smtp", messageId: info.messageId };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "SMTP send error";
    await logEmailDelivery({
      recipientEmail: params.to,
      subject: params.subject,
      purpose,
      provider: "smtp",
      status: "failed",
      errorMessage: msg,
      adminUserId: params.adminUserId,
      ownerId: params.ownerId,
    });
    throw err;
  }
}
