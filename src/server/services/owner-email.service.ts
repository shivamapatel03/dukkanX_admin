import { sendTransactionalEmail } from "@/server/integrations/email";

function wrapEmailLayout(title: string, bodyHtml: string): string {
  return `
  <div style="font-family:Inter,Arial,sans-serif;background:#ffffff;color:#111111;padding:28px;border-radius:14px;border:1px solid #e4e4e7;max-width:540px;margin:0 auto;">
    <div style="display:flex;align-items:center;gap:10px;margin-bottom:18px;">
      <span style="display:inline-block;background:#252525;color:#ffffff;font-weight:800;font-size:13px;padding:6px 10px;border-radius:8px;">DX</span>
      <span style="font-size:17px;font-weight:700;color:#111111;">DukaanX POS</span>
    </div>
    <h2 style="margin:0 0 12px 0;font-size:18px;color:#111111;">${title}</h2>
    ${bodyHtml}
    <hr style="border:none;border-top:1px solid #e4e4e7;margin:22px 0;" />
    <p style="margin:0;color:#71717a;font-size:11px;">
      Your Dukaan, Your Business, Your Growth. · DukaanX Account Security
    </p>
  </div>`;
}

export async function sendOwnerOtpEmail(params: {
  to: string;
  otp: string;
  purpose: "owner_email_auth" | "owner_email_verify";
  ownerId?: string | null;
}) {
  const actionText =
    params.purpose === "owner_email_verify"
      ? "verify your shop owner email address"
      : "sign in to your DukaanX POS account";

  return sendTransactionalEmail({
    to: params.to,
    subject: `Your DukaanX Verification Code: ${params.otp}`,
    purpose: params.purpose,
    ownerId: params.ownerId ?? null,
    text: `Hello,\n\nYour 6-digit DukaanX verification OTP to ${actionText} is: ${params.otp}\n\nThis code is valid for 5 minutes. Never share your OTP with anyone.\n\nRegards,\nTeam DukaanX`,
    html: wrapEmailLayout(
      "Verification Code",
      `<p style="color:#52525b;font-size:13px;line-height:1.5;">Use the 6-digit code below to ${actionText}:</p>
      <div style="font-size:30px;font-weight:800;letter-spacing:8px;color:#111111;background:#f4f4f5;border:1px solid #d4d4d8;padding:14px 22px;border-radius:10px;display:inline-block;margin:10px 0;">${params.otp}</div>
      <p style="color:#52525b;font-size:12px;">Expires in 5 minutes. If you did not request this code, you can safely ignore this email.</p>`
    ),
  });
}

export async function sendOwnerWelcomeEmail(params: {
  to: string;
  ownerName: string;
  ownerCode: string;
  ownerId: string;
}) {
  try {
    await sendTransactionalEmail({
      to: params.to,
      subject: "Welcome to DukaanX POS — Your Account Is Ready",
      purpose: "owner_welcome",
      ownerId: params.ownerId,
      text: `Hello ${params.ownerName},\n\nWelcome to DukaanX! Your shop owner account (${params.ownerCode}) is ready, and your free trial has been activated.\n\nYour shop products, customers, bills, and udhaar records stay safely synced offline and in the cloud.\n\nRegards,\nTeam DukaanX`,
      html: wrapEmailLayout(
        `Welcome to DukaanX, ${params.ownerName}!`,
        `<p style="color:#52525b;font-size:13px;line-height:1.6;">Your DukaanX Shop Owner account (<strong style="color:#111111;">${params.ownerCode}</strong>) is now active with a <strong>free trial</strong>.</p>
        <p style="color:#52525b;font-size:13px;line-height:1.6;">Your shop products, customers, bills, and udhaar records stay safely stored offline on your device and synced to your account.</p>`
      ),
    });
  } catch (err) {
    console.warn("[DukaanX Email] Failed to send welcome email:", err);
  }
}
