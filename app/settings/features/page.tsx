import { redirect } from "next/navigation";
import { after } from "next/server";
import { CalendarDays, ChartNoAxesColumn, HeartHandshake, Mail, Mic, Users } from "lucide-react";
import { FeatureRow } from "@/components/feature-row";
import { Card, Message, Row, Rows, Section } from "@/components/setting-parts";
import { SettingsShell } from "@/components/settings-shell";
import { buttonVariants } from "@/components/ui/button";
import { isAuthed } from "@/lib/auth";
import { checkCommunity, communityOffer, groupLimit, hasCommunity } from "@/lib/community";
import { emailConnected, hostedBy } from "@/lib/email/config";
import { countReaders } from "@/lib/email/readers";
import { featureStates } from "@/lib/features";
import { listGroups } from "@/lib/groups";
import { plausibleAccount } from "@/lib/plausible";
import { getShow, listEpisodes } from "@/lib/podcast";
import { supportMode, supportOffered } from "@/lib/support/config";
import { countActive, listSupporters } from "@/lib/support/supporters";

export const metadata = { title: "Features" };
export const dynamic = "force-dynamic";

const icon = { strokeWidth: 1.5 };
const tag = "pt-1 font-mono text-[11px] font-medium tracking-[0.06em] text-muted-foreground uppercase";
const count = (n: number, one: string, many: string) => `${n.toLocaleString("en-GB")} ${n === 1 ? one : many}`;

/** Settings > Features: what's on her page, and turning it on or off. Running it is in Manage. */
export default async function FeaturesPage({ searchParams }: { searchParams: Promise<{ closed?: string }> }) {
  if (!(await isAuthed())) redirect("/login");
  const { closed } = await searchParams;
  const host = hostedBy();
  // ask now when it's missing, because they may come straight back from changing plan
  if (host && !hasCommunity()) await checkCommunity();
  else if (host) after(() => checkCommunity().then(() => undefined));

  const community = hasCommunity();
  const offer = communityOffer();
  const states = featureStates();
  const show = getShow();
  const episodes = show ? listEpisodes({ publicOnly: false }).length : 0;
  const groups = listGroups();
  const names = groups.map((g) => g.name).join(", ");
  const readers = countReaders().confirmed;
  const connected = emailConnected();
  const mode = supportMode();
  const payers = countActive();
  const supporters = listSupporters().length;
  const canSupport = supportOffered() && community && connected;
  const goOn = payers > 0 ? ` ${payers === 1 ? "One person still pays" : `${payers} people still pay`} until they cancel.` : "";

  return (
    <SettingsShell current="features">
      <Section title="On your page">
        {closed && (
          <div className="pt-4">
            <Message>The group is closed. Members&rsquo; posts stay on their own profiles.</Message>
          </div>
        )}
        <Rows>
          <FeatureRow
            key={`podcast-${states.podcast}`}
            feature="podcast"
            icon={<Mic {...icon} />}
            title="Podcast"
            about="Publish episodes here and in podcast apps."
            state={states.podcast}
            status={show ? `${show.title}, ${episodes ? count(episodes, "episode", "episodes") : "no episodes yet"}.` : ""}
            setUp="/settings/features/podcast"
            manage={show ? "/manage/podcast" : undefined}
            ask={
              episodes > 0
                ? {
                    title: "Turn off the podcast?",
                    text: `The Podcast section leaves your page. ${episodes === 1 ? "The episode still plays" : `The ${episodes} episodes still play`}, here and in podcast apps. Publishing a new one turns it on again.`,
                  }
                : undefined
            }
          />
          <FeatureRow
            key={`email-${states.email}`}
            feature="email"
            icon={<Mail {...icon} />}
            title="Essays by email"
            about={
              connected || host
                ? "Readers can get your new essays in their inbox."
                : "Readers can get your new essays in their inbox. You need an account with an email service, Lettermint."
            }
            setUp={host ? undefined : "/settings/features/email"}
            state={states.email}
            status={`${count(readers, "reader", "readers")}. You choose for each essay.`}
            offStatus={readers > 0 ? `Off. New essays aren’t emailed. Your ${count(readers, "reader stays", "readers stay")} on the list.` : "Readers can get your new essays in their inbox."}
            manage={connected && (states.email === "on" || readers > 0) ? "/manage/email" : undefined}
            ask={readers > 0 ? { title: "Stop sending essays by email?", text: `New essays won’t be emailed, including any waiting to go out. Your ${count(readers, "reader stays", "readers stay")} on the list.` } : undefined}
            aside={<span className={tag}>Soon</span>}
          />
          <FeatureRow
            key={`groups-${states.groups}`}
            feature="groups"
            icon={<Users {...icon} />}
            title="Groups"
            about="A place for conversation that you host. People join from the app they already use."
            state={states.groups}
            status={`${names}.`}
            offStatus="Off. It isn’t on your page and nobody new can join. Nothing is deleted."
            setUp={groupLimit() > 0 ? "/settings/features/group" : undefined}
            manage={groups.length > 0 ? "/manage/groups" : undefined}
            another={groups.length > 0 && groups.length < groupLimit() ? { href: "/settings/features/group", label: "Start another" } : undefined}
            ask={{ title: "Turn off groups?", text: `${names} leaves your page and nobody new can join. The members stay and can keep talking.` }}
          />
        </Rows>
      </Section>

      <Section title={host ? "Creator" : "From your readers"} id="creator">
        {!community && (
          <Card className="mt-4">
            <h3 className="font-serif text-[22px] leading-[26px] tracking-[-0.015em]">When your readers want to pay you</h3>
            <p className="mt-1 text-sm text-ink-2">
              Support from readers, straight to your own account, essays only they can read in full, and more room for emails, uploads and groups.{offer?.price ? ` €${offer.price} a month instead of what you pay now.` : ""}
            </p>
            {offer ? (
              <>
                <a href={offer.url} rel="noreferrer" className={buttonVariants({ className: "mt-4" })}>
                  See Creator
                </a>
                <p className="mt-2.5 text-xs text-muted-foreground">Opens your account page on {host}, where you see what you&rsquo;ll pay before you switch.</p>
              </>
            ) : (
              <p className="mt-3 text-xs text-muted-foreground">We couldn&rsquo;t reach {host} just now. Try again in a few minutes.</p>
            )}
          </Card>
        )}
        <Rows>
          {(supportOffered() || supporters > 0) && (
            <FeatureRow
              key={`support-${states.support}`}
              feature="support"
              icon={<HeartHandshake {...icon} />}
              title="Support from readers"
              about={
                community && !connected
                  ? "Readers can pay you every month. Receipts go out by email, so your Publik needs email first."
                  : "Readers can pay you every month. You need a registered business."
              }
              state={states.support}
              status={
                !canSupport && mode
                  ? `Closed to new supporters, because ${!community ? "you’re no longer on Creator" : !connected ? "email isn’t connected" : "support is off on this server"}.${goOn}`
                  : mode === "test"
                    ? "On, with a test key. Only you see the support page."
                    : payers
                      ? `${count(payers, "supporter", "supporters")}.`
                      : "On. No supporters yet."
              }
              offStatus={`Off. Nobody new can support you.${goOn}`}
              setUp={canSupport ? "/manage/support" : undefined}
              manage={mode || supporters > 0 ? "/manage/support" : undefined}
              closed={!canSupport && mode != null}
              ask={payers > 0 ? { title: "Stop taking new support?", text: `The Support button leaves your page.${goOn} To end their payments, use “Stop all payments” under Manage.` } : undefined}
            />
          )}
        </Rows>
      </Section>

      <Section title="Only for you">
        <Rows>
          <FeatureRow
            key={`plausible-${states.plausible}`}
            feature="plausible"
            icon={<ChartNoAxesColumn {...icon} />}
            title="Visitor numbers"
            about="See how many people visit your page and what they read. You need an account with Plausible, a paid service that counts without cookies."
            state={states.plausible}
            status={`Counted with Plausible as ${plausibleAccount()?.site}.`}
            offStatus="Off. Visits aren’t counted. The numbers you have stay in Plausible."
            setUp="/settings/features/plausible"
            manage={states.plausible !== "none" ? "/settings/features/plausible" : undefined}
          />
        </Rows>
      </Section>

      <Section title="Later">
        <Row title="Events" help="Invite people to something with a date and a place.">
          <span className={tag}>
            <CalendarDays aria-hidden className="mr-1.5 inline size-3.5 align-[-2px]" strokeWidth={1.5} />
            Soon
          </span>
        </Row>
      </Section>
    </SettingsShell>
  );
}
