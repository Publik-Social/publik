import Link from "next/link";
import { redirect } from "next/navigation";
import { essayEmailAction, removeEmailReaderAction } from "@/app/actions";
import { CopyLink } from "@/components/copy-link";
import { LocalTime } from "@/components/local-time";
import { ManageShell } from "@/components/manage-shell";
import { OffNote } from "@/components/off-note";
import { Card, Empty, Message, Row, Section } from "@/components/setting-parts";
import { UsageMeter } from "@/components/usage-meter";
import { buttonVariants } from "@/components/ui/button";
import { isAuthed } from "@/lib/auth";
import { emailConnected, emailEnv, emailOn, emailOnServer, hostedBy, replyTo, siteHost, siteOrigin } from "@/lib/email/config";
import { LOOKS } from "@/lib/email/design";
import { savedDesign } from "@/lib/email/saved-design";
import { listMailings, type Mailing } from "@/lib/email/mailings";
import { whoBrought, type Brought as BroughtRow } from "@/lib/email/came-from";
import { countReaders, listReaders } from "@/lib/email/readers";
import { introductionsOn } from "@/lib/introductions";
import { savedWelcome } from "@/lib/email/welcome-text";
import { earlierMonths, sentThisMonth } from "@/lib/email/usage";
import { EmailForm } from "./email-form";

export const metadata = { title: "Email list" };

const PROBLEMS: Record<string, string> = {
  limit: "Not sent: it would go over this month’s emails.",
  off: "Not sent: essays by email was turned off.",
  "not-public": "Not sent: the essay isn’t open to everyone.",
  lettermint: "Stopped: Lettermint refused it. Check the key, the sender address and your plan there, then try again.",
};

const problem = (key: string | null) => {
  const host = hostedBy();
  if (key === "lettermint" && host) return `Stopped: ${host} couldn’t send it. Try again, and write to ${host} if it keeps happening.`;
  return PROBLEMS[key ?? ""] ?? "Not sent.";
};

const people = (n: number) => `${n.toLocaleString("en-GB")} ${n === 1 ? "reader" : "readers"}`;

/** Manage > Email list: how many went out, who gets them, and where replies go. */
export default async function EmailSettingsPage({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  const { saved, error } = await searchParams;
  if (!(await isAuthed())) redirect("/login");

  if (!emailConnected()) {
    return (
      <ManageShell current="email">
        <Card>
          {hostedBy() ? (
            <p className="text-sm text-ink-2">
              Soon people can get your new essays in their inbox. {hostedBy()} runs your Publik, so there&rsquo;s nothing for you to
              set up. You&rsquo;ll be able to turn it on here when it&rsquo;s ready.
            </p>
          ) : (
            <>
              <p className="text-sm text-ink-2">
                Let people get your new essays in their inbox. Your Publik isn&rsquo;t connected to an email service yet.
              </p>
              <Link href="/settings/features/email" className={buttonVariants({ className: "mt-4" })}>
                Set it up
              </Link>
            </>
          )}
        </Card>
      </ManageShell>
    );
  }

  const counts = countReaders();
  const readers = listReaders();
  const mailings = listMailings();
  const brought = whoBrought();
  const earlier = earlierMonths();
  const limit = emailEnv.monthlyLimit;
  const month = (key: string) => new Date(`${key}-01T00:00:00Z`).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });

  return (
    <ManageShell current="email">
      {(!emailOn() || saved === "1") && (
        <div className="flex flex-col gap-3">
          {saved === "1" && <Message>Saved.</Message>}
          {!emailOn() && <OffNote>Essays by email is off, so new essays aren’t emailed. Your readers stay on the list.</OffNote>}
        </div>
      )}
      <Section title="Readers">
        <div className="py-3.5">
          <p className="text-sm font-medium">{people(counts.confirmed)}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {[
              counts.pending && `${counts.pending} still to confirm`,
              counts.unsubscribed && `${counts.unsubscribed} unsubscribed`,
              counts.bounced && `${counts.bounced} bounced`,
              counts.complained && `${counts.complained} marked it as spam`,
            ]
              .filter(Boolean)
              .join(" · ") || "People sign up on your sign-up page, or in the follow box on your page"}
            {readers.length > 0 ? ". The list is yours: it’s in Download everything." : "."}
          </p>
          <Link href="/manage/email/import" className={buttonVariants({ variant: "secondary", size: "sm", className: "mt-3" })}>
            Import a list
          </Link>
          {readers.length > 0 && (
            <details className="mt-3">
              <summary className="w-fit cursor-pointer text-[13.5px] font-medium">Show addresses</summary>
              <ul className="mt-2 max-h-[360px] divide-y overflow-y-auto rounded-(--r-media) border px-4">
                {readers.map((r) => (
                  <li key={r.id} className="flex items-center justify-between gap-3 py-2">
                    <span className="min-w-0 truncate text-sm">{r.email}</span>
                    <form action={removeEmailReaderAction}>
                      <input type="hidden" name="id" value={r.id} />
                      <button type="submit" aria-label={`Remove ${r.email}`} className={buttonVariants({ variant: "ghost", size: "sm" })}>
                        Remove
                      </button>
                    </form>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </div>
      </Section>
      {brought.length > 0 && (
        <Section title="What brought new readers">
          <ul className="divide-y">
            {brought.slice(0, 5).map((b) => (
              <Brought key={b.id} {...b} />
            ))}
          </ul>
          {brought.length > 5 && (
            <details className="border-t pt-3">
              <summary className="w-fit cursor-pointer text-[13.5px] font-medium">Show all</summary>
              <ul className="mt-1 divide-y">
                {brought.slice(5).map((b) => (
                  <Brought key={b.id} {...b} />
                ))}
              </ul>
            </details>
          )}
          <p className="pt-3 text-xs text-muted-foreground">Counted from the page people signed up on. Nobody is followed around.</p>
        </Section>
      )}
      {emailOn() && (
        <Section title="Sign-up page">
          <Row
            title={
              <Link href="/follow" className="break-all hover:underline">
                {siteHost()}/follow
              </Link>
            }
            help="Share this link anywhere. Visitors can also sign up in the follow box on your page."
          >
            <CopyLink link={`${siteOrigin()}/follow`} label="Copy link" />
          </Row>
        </Section>
      )}
      <Section title="Introductions">
        <Row title={introductionsOn() ? "On" : "Off"} help="Readers introduce you to their friends in their own words, and you say which ones show beside your sign-up.">
          <Link href="/manage/email/introductions" className={buttonVariants({ variant: "secondary", size: "sm" })}>
            Open<span className="sr-only"> introductions</span>
          </Link>
        </Row>
      </Section>
      <Section title="Welcome email">
        <Row title={savedWelcome().on ? "On" : "Off"} help="The first email a new reader gets: a few words from you, and essays to start with.">
          <Link href="/manage/email/welcome" className={buttonVariants({ variant: "secondary", size: "sm" })}>
            {savedWelcome().on ? "Change" : "Write it"}
          </Link>
        </Row>
      </Section>
      <Section title="Sent">
        <div className="pt-4">
          <UsageMeter
            label="This month"
            used={sentThisMonth()}
            limit={limit}
            unit="emails"
            note={`One essay to ten readers is ten emails. Sign-up confirmations and welcome emails count too.${limit == null ? "" : " Starts over on the 1st."}`}
            action={
              limit != null && emailEnv.moreUrl ? (
                <a href={emailEnv.moreUrl} className={buttonVariants({ variant: "secondary", size: "sm" })}>
                  Add more
                </a>
              ) : undefined
            }
          />
        </div>
        {earlier.length > 0 && (
          <dl className="px-1 pt-3 text-xs">
            {earlier.map((m) => (
              <div key={m.month} className="flex justify-between gap-4 py-1">
                <dt className="text-muted-foreground">{month(m.month)}</dt>
                <dd className="tabular-nums">{m.sent.toLocaleString("en-GB")}</dd>
              </div>
            ))}
          </dl>
        )}
        {mailings.length === 0 ? (
          <Empty>No essays emailed yet. You choose when you publish one.</Empty>
        ) : (
          <ul className="divide-y pt-1">
            {mailings.map((m) => (
              <MailingRow key={m.id} mailing={m} waitingFor={counts.confirmed} />
            ))}
          </ul>
        )}
      </Section>

      <Section title="Design">
        <Row title={LOOKS[savedDesign().look].name} help="How your essays look in the inbox. Pick another design, change the colour, or bring your own HTML.">
          <Link href="/manage/email/design" className={buttonVariants({ variant: "secondary", size: "sm" })}>
            Change
          </Link>
        </Row>
      </Section>
      <Section title="Replies">
        <EmailForm key={replyTo() ?? ""} replyTo={replyTo() ?? ""} replyError={error === "reply"} />
        {!emailOnServer() && (
          <div className="pt-3">
            <Row title="Email service" help={`Lettermint, sending from ${emailEnv.from}`}>
              <Link href="/settings/features/email" className={buttonVariants({ variant: "secondary", size: "sm" })}>
                Change
              </Link>
            </Row>
          </div>
        )}
      </Section>
    </ManageShell>
  );
}

function MailingRow({ mailing: m, waitingFor }: { mailing: Mailing; waitingFor: number }) {
  const again = m.state === "held" || m.state === "failed" || m.state === "cancelled";
  return (
    <li className="flex items-center justify-between gap-4 py-3">
      <span className="min-w-0">
        <span className="block truncate text-sm font-medium">{m.slug ? <Link href={`/a/${m.slug}`} className="hover:underline">{m.title}</Link> : m.title}</span>
        <span className={`block text-xs ${m.state === "failed" || m.state === "held" ? "text-destructive" : "text-muted-foreground"}`}>
          {m.state === "waiting" ? (
            <>Goes to {people(waitingFor)} at <LocalTime iso={m.send_at} /></>
          ) : m.state === "sending" ? (
            `Sending: ${m.sent} of ${m.total}`
          ) : m.state === "sent" ? (
            <>
              {people(m.sent)} · <LocalTime iso={m.finished_at ?? m.send_at} />
              {m.failed > 0 && ` · ${m.failed} couldn’t be sent`}
            </>
          ) : m.state === "cancelled" ? (
            "Not emailed: stopped"
          ) : (
            problem(m.problem)
          )}
        </span>
      </span>
      {(m.state === "waiting" || (again && m.slug)) && (
        <form action={essayEmailAction} className="shrink-0">
          <input type="hidden" name="post" value={m.post_id} />
          <button type="submit" name="do" value={again ? "send" : "stop"} className={buttonVariants({ variant: "secondary", size: "sm" })}>
            {again ? "Email it now" : "Don’t send"}
          </button>
        </form>
      )}
    </li>
  );
}

/** One essay: how many signed up on it, and how many of them stayed. */
function Brought({ title, href, came, here, early, stayed }: BroughtRow) {
  return (
    <li className="flex items-baseline justify-between gap-4 py-3">
      <span className="min-w-0">
        {href ? (
          <Link href={href} className="font-serif text-[17px] leading-snug hover:underline">
            {title}
          </Link>
        ) : (
          <span className="text-sm">{title}</span>
        )}
        <span className="mt-0.5 block text-xs text-muted-foreground">
          {early > 0 ? `${stayed} of the first ${early} stayed three months` : here === came ? "All still here" : `${here} still here`}
        </span>
      </span>
      <span className="shrink-0 text-sm tabular-nums">{people(came)}</span>
    </li>
  );
}
