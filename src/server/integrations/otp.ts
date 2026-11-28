import { getEmailConfigStatus } from "./email";

export function getOtpConfigStatus() {
  const emailStatus = getEmailConfigStatus();
  return {
    provider: "email-smtp",
    configured: emailStatus.configured,
  };
}
