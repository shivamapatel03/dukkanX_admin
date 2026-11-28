import { sendTransactionalEmail } from "@/server/integrations/email";

function wrapEmailLayout(title: string, bodyHtml: string): string {
  return `
  <div style="font-family:Inter,Arial,sans-serif;background:#050900;color:#ffffff;padding:28px;border-radius:14px;border:1px solid #303030;max-width:540px;margin:0 auto;">
    <div style="display:flex;align-items:center;gap:10px;margin-bottom:18px;">
      <span style="display:inline-block;background:#A3F45B;color:#050900;font-weight:800;font-size:13px;padding:6px 10px;border-radius:8px;">DX</span>
      <span style="font-size:17px;font-weight:700;color:#A3F45B;">DukaanX POS</span>
    </div>
    <h2 style="margin:0 0 12px 0;font-size:18px;color:#ffffff;">${title}</h2>
    ${bodyHtml}
    <hr style="border:none;border-top:1px solid #252525;margin:22px 0;" />
    <p style="margin:0;color:#777777;font-size:11px;">
      Smart Retail. Simple Billing. · DukaanX Platform Notification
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
      `<p style="color:#A5A5A5;font-size:13px;line-height:1.5;">Use the 6-digit code below to ${actionText}:</p>
      <div style="font-size:30px;font-weight:800;letter-spacing:8px;color:#A3F45B;background:#151515;border:1px solid #303030;padding:14px 22px;border-radius:10px;display:inline-block;margin:10px 0;">${params.otp}</div>
      <p style="color:#A5A5A5;font-size:12px;">Expires in 5 minutes. If you did not request this code, you can ignore this email.</p>`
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
      subject: "Welcome to DukaanX POS — 7-Day Free Trial Activated",
      purpose: "owner_welcome",
      ownerId: params.ownerId,
      text: `Hello ${params.ownerName},\n\nWelcome to DukaanX! Your shop owner account (${params.ownerCode}) is ready, and your 7-day free trial has been activated.\n\nYour retail inventory, customers, and GST bills stay strictly offline on your Android device.\n\nRegards,\nTeam DukaanX`,
      html: wrapEmailLayout(
        `Welcome to DukaanX, ${params.ownerName}!`,
        `<p style="color:#A5A5A5;font-size:13px;line-height:1.6;">Your DukaanX Shop Owner account (<strong style="color:#A3F45B;">${params.ownerCode}</strong>) is now active with a <strong>7-day free trial</strong>.</p>
        <p style="color:#A5A5A5;font-size:13px;line-height:1.6;">All your shop inventory, barcodes, customer udhaar ledger, and GST invoices remain safely stored offline on your phone.</p>`
      ),
    });
  } catch (err) {
    console.warn("[DukaanX Email] Failed to send welcome email:", err);
  }
}

export async function sendPaymentReceiptEmail(params: {
  to: string;
  ownerName: string;
  ownerId: string;
  planName: string;
  amountInPaise: number;
  transactionRef: string;
  paymentId: string;
  expiryDate: Date;
}) {
  const amountInr = (params.amountInPaise / 100).toFixed(2);
  const expiryStr = params.expiryDate.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
  try {
    await sendTransactionalEmail({
      to: params.to,
      subject: `DukaanX Payment Receipt — ${params.planName} (₹${amountInr})`,
      purpose: "payment_receipt",
      ownerId: params.ownerId,
      text: `Hello ${params.ownerName},\n\nThank you for your DukaanX subscription payment!\n\nPlan: ${params.planName}\nAmount Paid: ₹${amountInr}\nTransaction Ref: ${params.transactionRef}\nPayment ID: ${params.paymentId}\nValid Until: ${expiryStr}\n\nRegards,\nTeam DukaanX`,
      html: wrapEmailLayout(
        "Subscription Payment Confirmed",
        `<p style="color:#A5A5A5;font-size:13px;">Hello ${params.ownerName}, your payment was verified and your plan is active.</p>
        <table style="width:100%;border-collapse:collapse;margin:14px 0;background:#151515;border:1px solid #303030;border-radius:8px;font-size:12px;">
          <tr><td style="padding:8px 12px;color:#A5A5A5;">Plan</td><td style="padding:8px 12px;color:#ffffff;font-weight:600;text-align:right;">${params.planName}</td></tr>
          <tr><td style="padding:8px 12px;color:#A5A5A5;">Amount Paid</td><td style="padding:8px 12px;color:#A3F45B;font-weight:700;text-align:right;">₹${amountInr}</td></tr>
          <tr><td style="padding:8px 12px;color:#A5A5A5;">Transaction Ref</td><td style="padding:8px 12px;color:#ffffff;text-align:right;">${params.transactionRef}</td></tr>
          <tr><td style="padding:8px 12px;color:#A5A5A5;">Payment ID</td><td style="padding:8px 12px;color:#ffffff;text-align:right;">${params.paymentId}</td></tr>
          <tr><td style="padding:8px 12px;color:#A5A5A5;">Valid Until</td><td style="padding:8px 12px;color:#ffffff;text-align:right;">${expiryStr}</td></tr>
        </table>`
      ),
    });
  } catch (err) {
    console.warn("[DukaanX Email] Failed to send payment receipt email:", err);
  }
}

export async function sendSupportEmailNotification(params: {
  to: string;
  ownerName: string;
  ownerId: string;
  ticketNumber: string;
  subject: string;
  message: string;
  isReply?: boolean;
}) {
  const heading = params.isReply
    ? `New Reply on Support Ticket ${params.ticketNumber}`
    : `Support Ticket Received (${params.ticketNumber})`;
  try {
    await sendTransactionalEmail({
      to: params.to,
      subject: `DukaanX Support [${params.ticketNumber}] — ${params.subject}`,
      purpose: params.isReply ? "support_reply" : "support_ticket_created",
      ownerId: params.ownerId,
      text: `Hello ${params.ownerName},\n\n${heading}\nSubject: ${params.subject}\n\n${params.message}\n\nView updates directly in the DukaanX Android app under Settings -> Support.\n\nRegards,\nDukaanX Support`,
      html: wrapEmailLayout(
        heading,
        `<p style="color:#A5A5A5;font-size:13px;">Hello ${params.ownerName},</p>
        <p style="color:#ffffff;font-size:13px;font-weight:600;margin:8px 0;">${params.subject}</p>
        <div style="background:#151515;border:1px solid #303030;border-radius:8px;padding:12px;color:#E5E5E5;font-size:13px;line-height:1.5;">${params.message}</div>
        <p style="color:#A5A5A5;font-size:12px;margin-top:12px;">Open DukaanX Android App &rarr; Settings &rarr; Help &amp; Support to reply.</p>`
      ),
    });
  } catch (err) {
    console.warn("[DukaanX Email] Failed to send support email:", err);
  }
}
