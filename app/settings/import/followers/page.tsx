import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { CopyLink } from "@/components/copy-link";
import { InstantSwitch } from "@/components/setting-controls";
import { Card, Message, Row, Rows, Section } from "@/components/setting-parts";
import { SettingsShell } from "@/components/settings-shell";
import { SubmitButton } from "@/components/submit-button";
import { buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { doorsOpenUntil, followersSince, oldAddresses, type OldAddress } from "@/lib/arriving";
import { isAuthed } from "@/lib/auth";
import { config } from "@/lib/config";
import { isLocked } from "@/lib/follow-requests";
import { lookup, myActor } from "@/lib/moves";
import { linkOldAddressAction, setDoorsAction, unlinkOldAddressAction } from "./actions";

export const metadata = { title: "Bring your followers" };
export const dynamic = "force-dynamic";

const ERRORS: Record<string, string> = {
  invalid: "That doesn’t look like a full username. It looks like @maja@mastodon.social.",
  lookup: "Couldn’t find that account. Check the username, or try again in a while if the other server is down.",
  self: "That’s your username here. Type the one you’re moving from.",
};
const day = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" });

/** Settings > Import > Bring your followers: name the old address, press Move there, let them in. */
export default async function BringFollowersPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  if (!(await isAuthed())) redirect("/login");
  const { error } = await searchParams;
  const old = oldAddresses();
  const until = doorsOpenUntil();
  const me = config.displayHandle.startsWith("@") ? config.displayHandle : `@${config.displayHandle}`;
  return (
    <SettingsShell current="import" heading="Bring your followers" back="/settings/import">
      <p className="text-[15px] leading-relaxed text-ink-2">
        Mastodon can ask your followers there to follow you here instead. Most of them don&rsquo;t have to do anything.
      </p>
      {error && ERRORS[error] && <Message bad>{ERRORS[error]}</Message>}

      <Section title="1. Your old username">
        {old.length > 0 && (
          <Rows>
            {old.map((a) => (
              <Row key={a.uri} title={a.handle} help="Linked to your Publik">
                <form action={unlinkOldAddressAction.bind(null, a.uri)}>
                  <SubmitButton busy="Removing…" variant="secondary" size="sm">
                    Remove
                  </SubmitButton>
                </form>
              </Row>
            ))}
          </Rows>
        )}
        {old.length === 0 && (
          <form action={linkOldAddressAction} className="flex flex-col gap-2 pt-4">
            <label htmlFor="old-address" className="text-sm font-medium">
              The full username you&rsquo;re moving from
            </label>
            <div className="flex gap-2">
              <Input id="old-address" name="address" required maxLength={300} placeholder="@maja@mastodon.social" autoCapitalize="none" autoCorrect="off" spellCheck={false} className="h-11 flex-1" />
              <SubmitButton busy="Looking…" className="h-11">
                Link it
              </SubmitButton>
            </div>
            <p className="text-xs text-muted-foreground">Nothing moves yet. This only tells Mastodon that the two accounts are both yours.</p>
          </form>
        )}
      </Section>

      {old.length > 0 && (
        <>
          <Section title="2. Let them in">
            {isLocked() || until ? (
              <InstantSwitch
                key={until ?? "closed"}
                title="Let new followers in for a week"
                help="You approve followers yourself. Turn this on so you don’t have to say yes to each one who comes along. It lets in everyone who follows you this week, not only people from Mastodon."
                helpOn={until ? `Everyone who follows you comes straight in until ${day(until)}. Then you approve them yourself again.` : undefined}
                initial={until != null}
                save={setDoorsAction}
              />
            ) : (
              <p className="py-3.5 text-sm text-ink-2">You let new followers in without asking, so they come straight in.</p>
            )}
          </Section>

          <Section title="3. Move on Mastodon">
            <div className="flex flex-col gap-4 pt-4">
              <Card className="flex flex-wrap items-center justify-between gap-3">
                <span className="min-w-0">
                  <span className="block text-xs text-muted-foreground">Your new full username</span>
                  <span className="block font-medium break-all">{me}</span>
                </span>
                <CopyLink link={me} label="Copy" variant="secondary" />
              </Card>
              <ol className="grid max-w-[480px] list-decimal gap-2 pl-5 text-sm text-ink-2 marker:text-muted-foreground">
                <li>Open the page for moving your account on your old server.</li>
                <li>Paste your new full username, and type your Mastodon password.</li>
                <li>Press Move followers.</li>
              </ol>
              <div className="flex flex-wrap gap-2">
                {old.map((a) => (
                  <a key={a.uri} href={new URL("/settings/migration", a.uri).href} target="_blank" rel="noreferrer" className={buttonVariants()}>
                    Open {new URL(a.uri).host}
                  </a>
                ))}
              </div>
              <p className="max-w-[480px] text-xs text-muted-foreground">
                If the page doesn&rsquo;t open, look for Moving to a different account under Account in your settings there. If Mastodon says the accounts aren&rsquo;t linked, wait a while and try again; it can take up to a day.
              </p>
            </div>
          </Section>

          <Section title="How it’s going">
            <Rows>
              {old.map((a) => (
                <Suspense key={a.uri} fallback={<Row title={a.handle} help="Asking the old server…" />}>
                  <Status old={a} />
                </Suspense>
              ))}
            </Rows>
          </Section>

          <Section title="Good to know">
            <ul className="grid max-w-[480px] list-disc gap-2 pt-4 pl-5 text-sm text-ink-2 marker:text-muted-foreground">
              <li>A move can&rsquo;t be undone, and Mastodon makes you wait 30 days before you can move again.</li>
              <li>Your old account stays, but it&rsquo;s closed for new posts and points here.</li>
              <li>They arrive over the next hours. Not everyone will: some servers and apps don&rsquo;t take part.</li>
              <li>
                Your posts don&rsquo;t come along by themselves.{" "}
                <Link href="/settings/import" className="underline underline-offset-4">
                  Import them
                </Link>{" "}
                before or after.
              </li>
              <li>The people you follow don&rsquo;t come along. Follow them again from here.</li>
            </ul>
          </Section>
        </>
      )}
    </SettingsShell>
  );
}

/** Whether the old server says she moved here, and who has followed since. */
async function Status({ old }: { old: OldAddress }) {
  const actor = await lookup(old.uri).catch(() => null);
  const count = followersSince(old.added_at);
  const to = actor?.successorId?.href;
  const help = !actor
    ? "The old server isn’t answering right now, so we can’t see whether the move has started."
    : to === myActor()
      ? "The move has started. New followers can keep coming for a few hours."
      : to
        ? "This account has moved, but to another username than this one."
        : "Not moved yet. Press Move followers on your old server when you’re ready.";
  return (
    <Row title={old.handle} help={help}>
      <span className="text-sm tabular-nums">
        {count.toLocaleString("en-GB")} new {count === 1 ? "follower" : "followers"}
      </span>
    </Row>
  );
}
