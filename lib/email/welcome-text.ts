/** What the welcome email says (Manage > Email list > Welcome email). Sending it is in lib/email/welcome. */
import { replyTo } from "@/lib/email/config";
import { cleanWelcome, type Welcome } from "@/lib/email/welcome-shape";
import { getSetting, setSetting } from "@/lib/settings";

const KEY = "email_welcome";

/** What she saved, or something to start from. */
export function savedWelcome(): Welcome {
  const saved = getSetting(KEY);
  if (saved) {
    try {
      return cleanWelcome(JSON.parse(saved));
    } catch {}
  }
  return {
    on: false,
    title: "Welcome",
    words: ["Thank you for signing up. My new essays and newsletters will come to this address as they’re published.", replyTo() && "I’d love to hear how you found me. Just answer this email."].filter(Boolean).join("\n\n"),
    heading: "Good to start with",
    essays: [],
  };
}

export const saveWelcome = (welcome: Welcome): void => setSetting(KEY, JSON.stringify(welcome));
export const welcomeOn = (): boolean => savedWelcome().on;
