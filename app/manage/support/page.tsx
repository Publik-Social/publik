import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { connectMollieAction, disconnectMollieAction, refundAction, stopEveryoneAction } from "@/app/support/actions";
import { ManageShell } from "@/components/manage-shell";
import { OffNote } from "@/components/off-note";
import { Card, Message, Row, Section, rowHelp, rowTitle } from "@/components/setting-parts";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { isAuthed } from "@/lib/auth";
import { COMMUNITY_PAGE, hasCommunity } from "@/lib/community";
import { emailConnected } from "@/lib/email/config";
import { getSetting } from "@/lib/settings";
import { SELLER_MAX, TEXT_MAX, euros, money, supportMode, supportOffered, supportSettings } from "@/lib/support/config";
import { day, price } from "@/lib/support/letters";
import { broughtAt } from "@/lib/support/moved";
import { allMonths } from "@/lib/support/months";
import { listSupporters, type Supporter } from "@/lib/support/supporters";
import { RegisterGuide } from "./register-guide";
import { SupportSettingsForm } from "./support-form";

export const metadata = { title: "Support from readers" };

const KEY_ERRORS: Record<string, string> = {
  key: "Mollie doesn’t know that key. Copy it again from Mollie; it starts with live_ or test_.",
  unverified: "Mollie hasn’t approved your account yet. Finish the steps in Mollie, then try again.",
  methods: "Turn on card payments or SEPA Direct Debit in Mollie first. Monthly payments need one of them.",
  "other-account": "That key belongs to a different Mollie account than the one your supporters pay to. Use a key from the same account.",
  unreachable: "Mollie didn’t answer. Try again in a few minutes.",
  active: "People still support you, and without the key they couldn’t cancel here. Stop all payments first.",
};

/** Manage > Support: who supports her, her Mollie account, and what the support page says. */
export default async function SupportSettingsPage({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  const { saved, error } = await searchParams;
  if (!(await isAuthed())) redirect("/login");
  if (!supportOffered()) notFound();

  const community = hasCommunity();
  // whoever has supporters keeps this page, to see them and stop their payments
  const supporters = listSupporters();
  const hasSupporters = supporters.length > 0;
  const months = allMonths();
  if (!community && !hasSupporters) {
    return (
      <ManageShell current="support">
        <Card>
          <h2 className="text-sm font-medium">Let readers support you</h2>
          <p className="mt-1.5 text-sm text-ink-2">
            Readers can pay you every month, straight to your own account. It&rsquo;s part of the Creator plan.
          </p>
          <Link href={COMMUNITY_PAGE} className={buttonVariants({ variant: "secondary", className: "mt-4" })}>
            See Creator
          </Link>
        </Card>
      </ManageShell>
    );
  }

  const email = emailConnected();
  if (!email && !hasSupporters) {
    return (
      <ManageShell current="support">
        <Card>
          <h2 className="text-sm font-medium">Let readers support you</h2>
          <p className="mt-1.5 text-sm text-ink-2">
            Readers can pay you every month, straight to your own account. Receipts go out by email, so connect email first.
          </p>
          <Link href="/settings/features" className={buttonVariants({ variant: "secondary", className: "mt-4" })}>
            Go to Features
          </Link>
        </Card>
      </ManageShell>
    );
  }

  const mode = supportMode();
  const active = supporters.filter((s) => s.state === "active").length;
  const settings = supportSettings();
  // set up once, so its switch is in Settings > Features
  const ready = settings.seller !== "";
  const canOpen = community && email && supportOffered();
  const brought = broughtAt() != null;
  const keyError = error ? KEY_ERRORS[error] : undefined;

  return (
    <ManageShell current="support">
      {!community && (
        <Message>
          You&rsquo;re no longer on Creator, so nobody new can support you. The people below still pay until they cancel or you stop
          their payments. <Link href={COMMUNITY_PAGE} className="font-medium text-foreground underline underline-offset-4">Go back to Creator</Link>
        </Message>
      )}
      {!email && (
        <Message>
          Email isn&rsquo;t connected, so nobody new can support you and receipts don&rsquo;t go out. The people below still pay.{" "}
          <Link href="/settings/features" className="font-medium text-foreground underline underline-offset-4">Go to Features</Link>
        </Message>
      )}
      {mode && ready && !settings.on && <OffNote>Support is off, so nobody new can support you. The people below still pay until they cancel.</OffNote>}
      {saved === "page" && <Message>Saved.</Message>}

      {supporters.length > 0 && <Supporters supporters={supporters} email={email} saved={saved} error={error} />}
      {months.length > 0 && (
        <Section title="A month from a supporter">
          <ul className="divide-y">
            {months.map((m) => (
              <li key={m.id} className="py-3 text-sm">
                <span className="font-medium">{m.giver}</span> to {m.email ?? "a friend"}
                <span className="text-muted-foreground">
                  {" "}· {m.email ? "until" : "ended"} {day(m.ends_at!)}
                </span>
              </li>
            ))}
          </ul>
        </Section>
      )}

      <Section title={mode ? "Mollie" : "Before you start"} id="mollie">
        <div className="flex flex-col gap-4 pt-4">
          {mode ? (
            <Card className="flex items-center justify-between gap-4 py-3">
              <span className="min-w-0">
                <span className={`${rowTitle} truncate`}>Connected to {getSetting("mollie_name") || "Mollie"}</span>
                <span className={rowHelp}>
                  {mode === "test" ? "Test key: only you see the support page, and no real money moves. Paste your live key to open it." : "Readers pay straight to your Mollie account. Publik takes no share."}
                </span>
              </span>
              <form action={disconnectMollieAction}>
                <Button type="submit" variant="secondary" size="sm">
                  Disconnect
                </Button>
              </form>
            </Card>
          ) : (
            <p className="text-sm text-ink-2">
              Readers pay you every month or year, straight to your own account at{" "}
              <a href="https://www.mollie.com" target="_blank" rel="noreferrer" className="underline underline-offset-4">
                Mollie
              </a>
              , a Dutch payment company. Publik takes no share. You need a registered business.
            </p>
          )}
          {(!mode || mode === "test" || keyError) && (
            <form action={connectMollieAction} className="grid gap-1.5">
              <Label htmlFor="key">{mode ? "New Mollie key" : "Mollie key"}</Label>
              <div className="flex gap-2">
                <Input id="key" name="key" type="password" autoComplete="off" spellCheck={false} required placeholder="live_…" aria-invalid={Boolean(keyError) || undefined} aria-describedby="key-note" />
                <Button type="submit" size="lg" variant={mode ? "secondary" : "default"}>
                  Connect
                </Button>
              </div>
              <p id="key-note" className={`text-xs ${keyError ? "font-medium text-destructive" : "text-muted-foreground"}`}>
                {keyError ?? "In Mollie, under Developers, API keys. Try everything with the test key first. The key is left out when you download everything."}
              </p>
            </form>
          )}
          {!mode && <RegisterGuide />}
        </div>
      </Section>

      {community && email && (
        <Section title="Coming from Substack?" id="substack">
          <Row
            title={brought ? "Readers from Substack" : "Bring readers who already pay"}
            help={brought ? "Who came along, what’s left to do, and how to undo it." : "Readers who pay for your Substack by card can go on without doing anything."}
          >
            <Link href="/manage/support/substack" className={buttonVariants({ variant: "secondary", size: "sm" })}>
              {brought ? "Open" : "See how"}
            </Link>
          </Row>
        </Section>
      )}

      {mode && (
        <Section title="Your support page" id="page">
          <SupportSettingsForm key={JSON.stringify(settings)} settings={settings} done={ready} canOpen={canOpen} limits={{ text: TEXT_MAX, seller: SELLER_MAX }} error={error} />
        </Section>
      )}

      {active > 0 && (
        <Section title="Stop all payments" id="stop">
          <details className="group py-3.5">
            <summary className="flex min-h-8 cursor-pointer list-none items-start justify-between gap-6">
              <span>
                <span className={rowTitle}>End every supporter&rsquo;s payments</span>
                <span className={rowHelp}>Do this before you delete your Publik or leave Mollie. You can&rsquo;t undo it.</span>
              </span>
              <span className={buttonVariants({ variant: "destructive", size: "sm", className: "group-open:hidden" })}>Stop</span>
            </summary>
            <form action={stopEveryoneAction} className="mt-3 flex flex-col items-start gap-3">
              <p className="text-sm text-ink-2">
                Nobody is charged again, support is turned off, and {email ? "everyone gets an email" : "nobody gets an email, because email isn’t connected"}. To support you again
                they would have to start over themselves.
              </p>
              <Button type="submit" variant="destructive">
                Stop all payments
              </Button>
            </form>
          </details>
        </Section>
      )}
    </ManageShell>
  );
}

function Supporters({ supporters, email, saved, error }: { supporters: Supporter[]; email: boolean; saved?: string; error?: string }) {
  const active = supporters.filter((s) => s.state === "active");
  const monthly = new Map<string, number>();
  for (const s of active) if (s.amount_cents) monthly.set(s.currency, (monthly.get(s.currency) ?? 0) + (s.period === "year" ? s.amount_cents / 12 : s.amount_cents));
  const sum = [...monthly].map(([currency, cents]) => money(Math.round(cents / 100) * 100, currency)).join(" and ");
  const where = [supporters.some((s) => s.source === "mollie") && "Mollie", supporters.some((s) => s.source === "stripe") && "Stripe"].filter(Boolean).join(" and ") || "Mollie";
  const shown = supporters.filter((s) => s.state !== "ended" || s.refund_owed);
  const ended = supporters.length - shown.length;
  return (
    <Section title="Supporters" id="supporters">
      <div className="py-3.5">
        <p className="text-sm font-medium">
          {active.length} {active.length === 1 ? "supporter" : "supporters"}
        </p>
        <p className="mt-0.5 text-xs text-muted-foreground">
          {sum ? `About ${sum} a month before ${where === "Mollie and Stripe" ? "their" : `${where}’s`} fees. ` : ""}
          Only you see this. Payments and payouts are in {where}.
          {ended > 0 && ` ${ended} earlier ${ended === 1 ? "supporter has" : "supporters have"} left.`}
        </p>
      </div>
      {saved === "stopped" && <Message>All payments are stopped{email ? ", and everyone got an email." : ". No emails went out, so tell the people below yourself."}</Message>}
      {saved === "refund" && <Message>Done. Nothing more to pay back there.</Message>}
      {error === "stop" && <Message bad>Some payments couldn&rsquo;t be stopped. Try again in a few minutes, or stop them in {where}.</Message>}
      {error === "refund" && <Message bad>Mollie didn&rsquo;t make the refund. Often the balance there is too low. Add money or pay it back yourself.</Message>}
      {shown.length > 0 && (
        <ul className="mt-1 max-h-[420px] divide-y overflow-y-auto rounded-(--r-media) border px-4">
          {shown.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3">
              <span className="min-w-0">
                <span className="block truncate text-sm">{s.email}</span>
                <span className={`block text-xs ${s.refund_owed || s.warned_at ? "text-destructive" : "text-muted-foreground"}`}>
                  {s.refund_owed
                    ? `Withdrew: pay back ${euros(s.amount_cents)} within 14 days`
                    : s.source === "apple" || s.source === "gift"
                      ? `From Substack, ${s.source === "gift" ? "for free" : "not by card"} · reads until ${day(s.paid_until!)}`
                    : s.state === "cancelled"
                      ? `${price(s)} · cancelled, paid until ${day(s.paid_until!)}`
                      : s.warned_at
                        ? `${price(s)} · last payment didn’t go through`
                        : `${price(s)} · since ${day(s.started_at!)}${s.source === "stripe" ? " · from Substack" : ""}`}
                </span>
              </span>
              {s.refund_owed === 1 && (
                <form action={refundAction} className="flex gap-2">
                  <input type="hidden" name="id" value={s.id} />
                  <Button type="submit" name="do" value="retry" size="sm" variant="secondary">
                    Pay back now
                  </Button>
                  <Button type="submit" name="do" value="done" size="sm" variant="ghost">
                    Already done
                  </Button>
                </form>
              )}
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}
