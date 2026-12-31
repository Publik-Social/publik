/** The design she chose for her essay emails, and her own HTML if she has any. */
import { cleanDesign, type EmailDesign } from "@/lib/email/design";
import { EMAIL_HTML_KEY, getSetting, setSetting } from "@/lib/settings";

const DESIGN_KEY = "email_design";
const TEST_TO_KEY = "email_test_to";
const TESTS_KEY = "email_tests";
/** enough to try things out, too few to write to strangers with */
const TESTS_A_DAY = 20;

export function savedDesign(): EmailDesign {
  try {
    return cleanDesign(JSON.parse(getSetting(DESIGN_KEY) || "null"));
  } catch {
    return cleanDesign(null);
  }
}

/** Her HTML as she wrote it, with outside pictures already copied here. It stays when she goes back to a design. */
export const ownHtml = (): string => getSetting(EMAIL_HTML_KEY) ?? "";

export function saveDesign(design: EmailDesign, html: string | null): void {
  setSetting(DESIGN_KEY, JSON.stringify(design));
  if (html != null) setSetting(EMAIL_HTML_KEY, html);
}

export const lastTestTo = (): string => getSetting(TEST_TO_KEY) ?? "";

/** Counts a test email. False when today's are used up. */
export function takeTest(to: string, now = new Date()): boolean {
  const today = now.toISOString().slice(0, 10);
  const [day, count] = (getSetting(TESTS_KEY) ?? "").split(" ");
  const used = day === today ? Number(count) || 0 : 0;
  if (used >= TESTS_A_DAY) return false;
  setSetting(TESTS_KEY, `${today} ${used + 1}`);
  setSetting(TEST_TO_KEY, to);
  return true;
}
