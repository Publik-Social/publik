import { hostedBy } from "@/lib/email/config";

/** Hosted copies (and publik.social, with PUBLIK_TRIAL_URL) offer a quiet way to try Publik in the join sheet. */
export function trialLink(): string | null {
  const host = hostedBy();
  return host ? `https://${host}/start` : process.env.PUBLIK_TRIAL_URL || null;
}
