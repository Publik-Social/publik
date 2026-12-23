/**
 * Sending through Lettermint over HTTPS (EU, and works where a host blocks
 * SMTP). Opens and clicks are never tracked, whatever the route says.
 */
import { emailEnv } from "@/lib/email/config";
import { getProfile } from "@/lib/profile";

export type OutgoingEmail = {
  to: string;
  subject: string;
  html: string;
  text: string;
  headers?: Record<string, string>;
  replyTo?: string | null;
  /** the same key never sends twice within 24 hours */
  key: string;
};

export type SendResult =
  | { ok: true }
  /** `refused`: Lettermint said no to this content or address. `conflict`: this key was used before. `later`: try again. `setup`: key, plan or sender problem. `limit`: whoever hosts this Publik says the month is used up */
  | { ok: false; why: "refused" | "conflict" | "later" | "setup" | "limit"; detail: string };

/** Anna Loverus <anna@letters.example>, with nothing in the name that could break the header */
function sender(from = emailEnv.from): string {
  const name = getProfile().name.replace(/[\u0000-\u001f"<>\\]/g, "").trim();
  return name ? `"${name}" <${from}>` : String(from);
}

function payload(mail: OutgoingEmail, route: string | null, from?: string) {
  return {
    ...(route && { route }),
    from: sender(from),
    to: [mail.to],
    ...(mail.replyTo && { reply_to: [mail.replyTo] }),
    subject: mail.subject.slice(0, 990),
    html: mail.html,
    text: mail.text,
    ...(mail.headers && { headers: mail.headers }),
    settings: { track_opens: false, track_clicks: false },
  };
}

async function post(path: string, body: unknown, headers: Record<string, string> = {}): Promise<SendResult> {
  let res: Response;
  try {
    res = await fetch(`${emailEnv.api}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-lettermint-token": emailEnv.token ?? "", ...headers },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(30_000),
    });
  } catch (error) {
    return { ok: false, why: "later", detail: String(error instanceof Error ? error.message : error) };
  }
  if (res.ok) return { ok: true };
  const detail = `Lettermint ${res.status}: ${(await res.text().catch(() => "")).slice(0, 300)}`;
  if (res.status === 402) return { ok: false, why: "limit", detail };
  if (res.status === 409) return { ok: false, why: "conflict", detail };
  if (res.status === 400 || res.status === 413 || res.status === 422) return { ok: false, why: "refused", detail };
  if (res.status === 429 || res.status >= 500) return { ok: false, why: "later", detail };
  return { ok: false, why: "setup", detail };
}

/** Essays: one email per reader, up to 500 in a call. */
export function sendEssays(mails: OutgoingEmail[]): Promise<SendResult> {
  return post("/send/batch", mails.map((m) => ({ ...payload(m, emailEnv.route), idempotency_key: m.key })));
}

/** One email that isn't an essay (the sign-up confirmation), on the project's default route. */
export function sendOne(mail: OutgoingEmail): Promise<SendResult> {
  return post("/send", payload(mail, null), { "Idempotency-Key": mail.key });
}

/** A first email with a key and sender that aren't saved yet: it only works when both are right. */
export function sendWith(token: string, from: string, mail: OutgoingEmail): Promise<SendResult> {
  return post("/send", payload(mail, null, from), { "Idempotency-Key": mail.key, "x-lettermint-token": token });
}
