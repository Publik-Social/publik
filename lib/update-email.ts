/**
 * An email to the owner when a security fix for Publik is out (lib/version
 * finds it). Off until she turns it on in Settings > Account, and only on a
 * Publik she runs herself with email connected: it goes out through her own
 * Lettermint account. One email for each fix; nothing about other releases.
 */
import { emailConnected, hostedBy, siteHost } from "@/lib/email/config";
import { noteLetter } from "@/lib/email/letter";
import { sendOne, type SendResult } from "@/lib/email/lettermint";
import { countSent } from "@/lib/email/usage";
import { getSetting, setSetting } from "@/lib/settings";
import { availableUpdate, REPO_URL } from "@/lib/version";

const TO = "update_email_to";
const SENT = "update_email_sent";
/** between tries when Lettermint can't send it */
const AGAIN_MS = 60 * 60 * 1000;

/** Settings offers it: email works here, and releases are looked for. */
export const canEmailUpdates = () => emailConnected() && !hostedBy() && process.env.PUBLIK_UPDATE_CHECK !== "off";

/** Where the email goes, or null while it's off. */
export const updateEmailTo = () => getSetting(TO) || null;

export const stopUpdateEmails = () => setSetting(TO, "");

/** Turns it on once a first email went through, so a wrong address or key shows now and not on the day it matters. */
export async function startUpdateEmails(to: string): Promise<SendResult> {
  const result = await sendOne({
    to,
    key: `updates-on:${crypto.randomUUID()}`,
    ...noteLetter({
      subject: "You’ll hear about security fixes here",
      kicker: "Your Publik",
      title: "You’ll hear about security fixes here",
      paragraphs: [`When a security fix for Publik is out, ${siteHost()} sends an email to this address. You won’t get one for other new versions.`],
      small: "You can turn this off in Settings, under Account.",
    }),
  });
  if (result.ok) {
    countSent(1);
    setSetting(TO, to);
  }
  return result;
}

let lastTry = 0;

/** From the clock: the email about a security fix this copy misses, once for each fix. */
export async function sendUpdateEmail(): Promise<void> {
  const to = updateEmailTo();
  if (!to || !canEmailUpdates()) return;
  const update = availableUpdate();
  if (!update?.security || getSetting(SENT) === update.security || Date.now() - lastTry < AGAIN_MS) return;
  lastTry = Date.now();
  const result = await sendOne({
    to,
    key: `security:${siteHost()}:${update.security}`,
    ...noteLetter({
      subject: `Update your Publik: security fix in ${update.latest}`,
      kicker: "Your Publik",
      title: "A security fix is out",
      paragraphs: [
        `Publik ${update.latest} closes a security hole. ${siteHost()} still runs ${update.current}, so update it as soon as you can.`,
        "Download everything in Settings first, to have a backup. Then get the newest version at your host and restart. Your posts and photos stay.",
      ],
      button: { label: "How to update", url: `${REPO_URL}#updating` },
      small: `What’s new: ${update.notesUrl}\nYou get this because you asked for it in Settings, under Account. You can turn it off there.`,
    }),
  });
  // a conflict means this very email went out already
  if (result.ok) countSent(1);
  if (result.ok || result.why === "conflict") setSetting(SENT, update.security);
  else console.error("[update] security email not sent:", result.detail);
}
