import { getTwilioConfigStatus } from "./twilio";
import { getEmailConfigStatus } from "./email";

export function getOtpConfigStatus() {
  return {
    ...getTwilioConfigStatus(),
    email: getEmailConfigStatus(),
  };
}
