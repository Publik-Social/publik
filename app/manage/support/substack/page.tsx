import Link from "next/link";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { ManageShell } from "@/components/manage-shell";
import { Card, Message, Row, Section, rowHelp, rowTitle } from "@/components/setting-parts";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { isAuthed } from "@/lib/auth";
import { hasCommunity } from "@/lib/community";
import { emailConnected } from "@/lib/email/config";
import { leftThisMonth } from "@/lib/email/usage";
import { supportOffered } from "@/lib/support/config";
import { movedLetter } from "@/lib/support/letters";
import { moveState, type Move } from "@/lib/support/moved";
import { stripeMode } from "@/lib/support/stripe";
import { listSupporters, type Supporter } from "@/lib/support/supporters";
import { bringOverAction, connectStripeAction, forgetAction, lookAgainAction, removeFeeAction, tellAction } from "./actions";
import { ListForm } from "./list-form";

export const metadata = { title: "Readers from Substack" };
export const dynamic = "force-dynamic";

const KEY_ERRORS: Record<string, string> = {
  key: "Stripe doesn’t know that key. Copy it again; it starts with rk_live_.",
  full: "That key can do everything in your Stripe account, and Publik doesn’t need that. Make one with custom permissions; it starts with rk_live_.",
  customers: "The key can’t see who pays. Edit it in Stripe and set Customers to Read, then try again.",
  subscriptions: "The key can’t cancel for a reader who asks. Edit it in Stripe and set Subscriptions to Write, then try again.",
  portal: "The key can’t let readers change their card. Edit it in Stripe and set Customer portal to Write, then try again.",
  "other-account": "That key belongs to a different Stripe account than the one your readers pay to.",
  unreachable: "Stripe didn’t answer. Try again in a few minutes.",
};
const FEE_ERRORS: Record<string, string> = {
  "fee-connected": "Stripe didn’t allow it, and nothing has changed. Most likely Substack is still connected: do the step above first. If it’s already gone from the list, ask Substack’s support to remove their fee without cancelling anyone.",
  "fee-failed": "Stripe didn’t answer, and nothing has changed. Try again in a few minutes.",
};

const n = (count: number) => count.toLocaleString("en-GB");
const readers = (count: number) => `${n(count)} ${count === 1 ? "reader" : "readers"}`;
const link = "font-medium text-foreground underline underline-offset-4";

function Out({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className={link}>
      {children}
    </a>
  );
}

/** Manage > Support > From Substack: bring readers who already pay, in the order that keeps their payments running. */
export default async function FromSubstackPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  if (!(await isAuthed())) redirect("/login");
  const mode = stripeMode();
  // whoever has brought readers keeps this page
  if (!mode && (!supportOffered() || !hasCommunity() || !emailConnected())) redirect("/manage/support");
  const move = moveState();
  const keyError = error ? KEY_ERRORS[error] : undefined;

  return (
    <ManageShell current="support" heading="Readers from Substack" back="/manage/support">
      <p className="text-[15px] leading-relaxed text-ink-2">
        Readers who pay for your Substack by card pay into your own Stripe account. Those payments go on when you leave, and you can bring them here.
        New supporters always pay through Mollie.
      </p>
      <Card>
        <p className="text-sm font-medium">Never press these two in Substack</p>
        <p className="mt-1 text-sm text-ink-2">
          &ldquo;Turn off paid subscriptions&rdquo; and &ldquo;Disconnect Stripe&rdquo; cancel every reader and pay them back. You don&rsquo;t need either of them.
        </p>
      </Card>

      {move.keyProblem && (
        <Message bad>Stripe no longer accepts your key, so readers can&rsquo;t cancel here and we can&rsquo;t see who still pays. Make a new key and paste it below.</Message>
      )}

      <Section title="1. Connect Stripe" id="stripe">
        {mode && (
          <Row title="Connected to Stripe" help={mode === "test" ? "Test key: these aren’t real payments." : "Publik looks once an hour who still pays."} />
        )}
        {(!mode || move.keyProblem || keyError) && (
          <form action={connectStripeAction} className="grid gap-4 pt-4">
            <ol className="grid max-w-[56ch] list-decimal gap-2 pl-5 text-sm text-ink-2">
              <li>
                Open <Out href="https://dashboard.stripe.com/apikeys">API keys in Stripe</Out> and choose Create secret key, then custom permissions.
              </li>
              <li>
                Set <b className="font-medium text-foreground">Customers</b> to Read, <b className="font-medium text-foreground">Subscriptions</b> to Write and{" "}
                <b className="font-medium text-foreground">Customer portal</b> to Write. Leave everything else at None.
              </li>
              <li>Create the key and paste it here.</li>
            </ol>
            <div className="grid gap-1.5">
              <Label htmlFor="key">Stripe key</Label>
              <div className="flex gap-2">
                <Input id="key" name="key" type="password" autoComplete="off" spellCheck={false} required placeholder="rk_live_…" aria-invalid={Boolean(keyError) || undefined} aria-describedby="key-note" />
                <Button type="submit" size="lg">
                  Connect
                </Button>
              </div>
              <p id="key-note" className={`text-xs ${keyError ? "font-medium text-destructive" : "text-muted-foreground"}`}>
                {keyError ?? "Connecting only looks, and changes nothing in Stripe. The key can’t move money, and is left out when you download everything."}
              </p>
            </div>
          </form>
        )}
      </Section>

      {mode && move.found && <Who move={move} />}
      {mode && move.brought && (
        <>
          <Section title="3. Leave Substack" id="leave">
            <div className="divide-y">
              <Row title="Bring your essays first" help="Then your paying readers have something to read here from the first day. Import your list of subscribers too, so they get new essays by email.">
                <Link href="/settings/import" className={buttonVariants({ variant: "secondary", size: "sm" })}>
                  Import
                </Link>
              </Row>
              <Row
                title="Disconnect Substack inside Stripe"
                help="In Stripe, open Installed apps, choose Substack and disconnect it. Do it there, never in Substack. The payments go on."
              >
                <a href="https://dashboard.stripe.com/settings/apps" target="_blank" rel="noreferrer" className={buttonVariants({ variant: "secondary", size: "sm" })}>
                  Open Stripe
                </a>
              </Row>
              <Fee move={move} error={error ? FEE_ERRORS[error] : undefined} />
              <Row
                title="Put your own name on their card statement"
                help={
                  <>
                    It may still say Substack. Change it in Stripe under <Out href="https://dashboard.stripe.com/settings/public">Public details</Out>, and turn on receipts
                    for successful payments under <Out href="https://dashboard.stripe.com/settings/emails">Customer emails</Out>.
                  </>
                }
              />
            </div>
          </Section>
          <Tell move={move} example={examples()} />
          <Section title="5. Close your Substack last" id="close">
            <p className="max-w-[60ch] py-3.5 text-sm text-ink-2">
              Keep it up until everyone has had the email and the readers from the iPhone app have had time to stop their payment. A last post there that says where you are now helps too.
            </p>
          </Section>
        </>
      )}

      {mode && (
        <Section title="Undo" id="undo">
          <details className="group py-3.5">
            <summary className="flex min-h-8 cursor-pointer list-none items-start justify-between gap-6">
              <span>
                <span className={rowTitle}>Disconnect Stripe from Publik</span>
                <span className={rowHelp}>Forgets the key and the readers from Substack. Their payments in Stripe go on.</span>
              </span>
              <span className={buttonVariants({ variant: "destructive", size: "sm", className: "group-open:hidden" })}>Disconnect</span>
            </summary>
            <form action={forgetAction} className="mt-3 flex flex-col items-start gap-3">
              <p className="max-w-[60ch] text-sm text-ink-2">
                They can no longer read your essays for supporters or cancel here, and links in emails they already got stop working. Stripe keeps charging them until you cancel their
                payments there.
              </p>
              <Button type="submit" variant="destructive">
                Disconnect and forget them
              </Button>
            </form>
          </details>
        </Section>
      )}
    </ManageShell>
  );
}

function Line({ title, help, count, always = false }: { title: string; help: string; count: number; always?: boolean }) {
  if (!count && !always) return null;
  return (
    <Row title={title} help={help}>
      <span className="text-sm font-medium tabular-nums">{n(count)}</span>
    </Row>
  );
}

function Who({ move }: { move: Move }) {
  const found = move.found!;
  const come = found.paying + found.leaving;
  return (
    <Section title="2. Who comes along" id="who">
      <div className="divide-y">
        {move.brought ? (
          <>
            <Line title="Pay by card" help="They’re here. They can read every essay for supporters, and their payment goes on." count={move.stripe} always />
            <Line title="Pay in the iPhone app" help="Nobody can move that payment. They can read here until what they paid for ends." count={move.apple} />
            <Line title="Read for free" help="You or someone else gave them a subscription. They can read here until it ends." count={move.gift} />
          </>
        ) : (
          <>
            <Line title="Pay by card" help="They come along, and their payment goes on." count={found.paying} always />
            <Line title="Have cancelled" help="They come along too, and can read until what they paid for ends." count={found.leaving} />
          </>
        )}
        <Line title="No email address in Stripe" help="They can’t sign in here. Add their address in Stripe, and they come along within an hour." count={found.noEmail} />
        <Line title="Other payments" help="Not from Substack. Publik leaves them alone." count={found.other} />
      </div>
      {!move.brought &&
        (come > 0 ? (
          <div className="flex flex-col items-start gap-3 pt-3.5">
            <p className="max-w-[60ch] text-sm text-ink-2">Nothing changes in Stripe or on Substack yet, and no email goes out.</p>
            <div className="flex flex-wrap gap-2">
              <form action={bringOverAction}>
                <Button type="submit">Bring {readers(come)} over</Button>
              </form>
              <LookAgain />
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-start gap-3 pt-3.5">
            <Message>We found no payments from Substack in this Stripe account. Check that it&rsquo;s the account Substack pays you through.</Message>
            <LookAgain />
          </div>
        ))}
      {move.brought && (
        <div className="grid gap-3 border-t pt-3.5">
          <div>
            <p className={rowTitle}>Readers who don&rsquo;t pay by card</p>
            <p className="mt-0.5 max-w-[60ch] text-xs text-muted-foreground">
              Some pay in Substack&rsquo;s iPhone app, and some read for free. Only Substack knows who they are. In your Substack dashboard, open Subscribers, show those who are paid, and
              export them. Pick that file here.
            </p>
          </div>
          <ListForm again={move.apple + move.gift > 0} />
          <LookAgain />
        </div>
      )}
    </Section>
  );
}

function LookAgain() {
  return (
    <form action={lookAgainAction}>
      <Button type="submit" variant="ghost">
        Look in Stripe again
      </Button>
    </form>
  );
}

function Fee({ move, error }: { move: Move; error?: string }) {
  const going = move.fee === "going" && move.withFee > 0;
  return (
    <div className="py-3.5">
      <div className="flex items-start justify-between gap-6">
        <div className="min-w-0">
          <span className={rowTitle}>{move.withFee > 0 ? "Stop Substack’s 10%" : "Substack’s 10% is gone"}</span>
          <span className={rowHelp}>
            {going
              ? `Working on it: ${n(move.withFee)} left. You can close this page.`
              : move.withFee > 0
                ? `Substack still takes its share of ${move.withFee === 1 ? "one payment" : `${n(move.withFee)} payments`}, also after you’ve disconnected it. Publik can remove it for you. Your readers pay the same as before.`
                : "Everything your readers pay is yours, before Stripe’s own fees."}
          </span>
        </div>
        {move.withFee > 0 && !going && (
          <form action={removeFeeAction} className="shrink-0">
            <Button type="submit" size="sm">
              Remove it
            </Button>
          </form>
        )}
      </div>
      {error && (
        <div className="mt-3">
          <Message bad>{error}</Message>
        </div>
      )}
    </div>
  );
}

/** What the emails say, with a real reader's details where there is one. */
function examples(): { card?: string; others?: string } {
  const all = listSupporters();
  const text = (s?: Supporter) => s && movedLetter(s).text.replaceAll(s.token, "…");
  return { card: text(all.find((s) => s.source === "stripe" && s.state === "active")), others: text(all.find((s) => s.source === "apple" && s.state === "cancelled")) };
}

function Tell({ move, example }: { move: Move; example: { card?: string; others?: string } }) {
  const left = leftThisMonth();
  return (
    <Section title="4. Tell your readers" id="tell">
      <div className="grid gap-3 py-3.5">
        <p className="max-w-[60ch] text-sm text-ink-2">
          Everyone from Substack gets one email. Those who pay by card hear that they don&rsquo;t need to do anything. The others hear how long they can read, and how to stop the payment on
          their iPhone. Send it when your essays are here.
        </p>
        {[
          ["To readers who pay by card", example.card],
          ["To readers from the iPhone app", example.others],
        ].map(
          ([title, text]) =>
            text && (
              <details key={title} className="rounded-(--r-media) border bg-card px-4 py-3">
                <summary className="cursor-pointer text-sm font-medium">{title}</summary>
                <p className="mt-3 text-sm leading-relaxed break-words whitespace-pre-line text-ink-2">{text}</p>
              </details>
            ),
        )}
        {move.telling ? (
          <Message>
            {move.untold === 0
              ? "Everyone has had the email. Whoever comes along later gets it too."
              : left === 0
                ? `Your emails for this month are used up. ${readers(move.untold)} will get theirs next month, or when you add more.`
                : `On its way: ${n(move.untold)} left. You can close this page.`}
          </Message>
        ) : move.untold > 0 ? (
          <details className="group">
            <summary className="inline-flex cursor-pointer list-none">
              <span className={buttonVariants({ className: "group-open:hidden" })}>Send the email to {readers(move.untold)}</span>
            </summary>
            <form action={tellAction} className="flex flex-col items-start gap-3">
              <p className="max-w-[60ch] text-sm text-ink-2">
                {readers(move.untold)} will get it in the next few minutes. You can&rsquo;t take it back.
                {left != null && left < move.untold && ` You have ${n(left)} emails left this month, so some get theirs later.`}
              </p>
              <Button type="submit">Send it now</Button>
            </form>
          </details>
        ) : null}
      </div>
    </Section>
  );
}
