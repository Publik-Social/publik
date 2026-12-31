import Link from "next/link";
import { redirect } from "next/navigation";
import { CopyLink } from "@/components/copy-link";
import { InstantSwitch } from "@/components/setting-controls";
import { Card, Row, Rows, Section, rowHelp, rowTitle } from "@/components/setting-parts";
import { AppHeader } from "@/components/app-header";
import { PageHead, frame, measure } from "@/components/page-frame";
import { unreadActivityCounts } from "@/lib/activity";
import { unreadCount } from "@/lib/social";
import { TellingNotes, TellingPicture } from "@/components/telling-tools";
import { buttonVariants } from "@/components/ui/button";
import { isAuthed } from "@/lib/auth";
import { config } from "@/lib/config";
import { emailOn } from "@/lib/email/config";
import { seenTelling } from "@/lib/first-steps";
import { listPostsPaged } from "@/lib/posts";
import { getProfile } from "@/lib/profile";
import { codeFor, reminderDates, tellingNotes } from "@/lib/telling";
import { setRemindersAction } from "./actions";

export const metadata = { title: "Make a post" };
export const dynamic = "force-dynamic";

const day = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long" });

/** Invite friends > Make a post: what to post where her followers are now, so they can find her here. */
export default async function TellPage() {
  if (!(await isAuthed())) redirect("/login");
  seenTelling();
  const email = emailOn();
  const site = new URL(config.origin).host;
  const link = `${config.origin}/follow`;
  const dates = reminderDates();
  // only what anyone may see: the picture is made to be posted
  const photos = listPostsPaged("photo", 12, { visitor: true })
    .posts.flatMap((p) => p.media.filter((m) => m.media_type === "image").slice(0, 1))
    .slice(0, 6)
    .map((m) => ({ src: m.path, alt: m.alt_text ?? "" }));
  const plan = [
    { when: "Today", what: "Post the note and the picture", help: "Put the link in your old profile too" },
    { when: dates ? day(dates[0]) : "In a week", what: "Post the picture again", help: "Many people miss it the first time" },
    { when: dates ? day(dates[1]) : "In a month", what: "Show something new you’ve shared here", help: "Then leave your old page up, with the link on it" },
  ];
  return (
    <main className="min-h-screen pb-24">
      <AppHeader handle={config.displayHandle} me={getProfile()} unread={unreadCount()} activity={unreadActivityCounts().total} authed back="/invite" folio={{ section: "Invite friends" }} />
      <div className={`${frame} pt-6 sm:pt-9`}>
      <PageHead title="Make a post" />
      <div className={`${measure} flex flex-col gap-9 pt-6`}>
      <p className="text-[15px] leading-relaxed text-ink-2">
        Instagram and Facebook don&rsquo;t let you bring your followers along. What works is telling them where you are now, more than once. You post everything yourself: Publik never signs in there and never writes to anyone for you.
      </p>

      <Section title="A picture for your story">
        <TellingPicture site={site} code={codeFor(link)} avatar={getProfile().avatarUrl} photos={photos} />
      </Section>

      <Section title="A note to post">
        <TellingNotes notes={tellingNotes({ site, handle: config.displayHandle, email }).slice(0, 2)} />
      </Section>

      <Section title="A link for your old profile">
        <Card className="mt-4 flex items-center justify-between gap-3">
          <span className="min-w-0 text-[16px] font-medium wrap-anywhere">{site}/follow</span>
          <CopyLink link={link} label="Copy" variant="secondary" />
        </Card>
        <Row title="See what they see" help={email ? "One simple page: follow by email, or from an app they already have" : "One simple page: follow from an app they already have"}>
          <Link href="/follow" className={buttonVariants({ variant: "secondary", size: "sm" })}>
            Open
          </Link>
        </Row>
      </Section>

      <Section title="Say it more than once">
        <Rows>
          {plan.map((p) => (
            <div key={p.what} className="flex items-baseline gap-4 py-3.5">
              <span className="w-24 shrink-0 text-xs text-muted-foreground">{p.when}</span>
              <span className="min-w-0">
                <span className={rowTitle}>{p.what}</span>
                <span className={rowHelp}>{p.help}</span>
              </span>
            </div>
          ))}
          <InstantSwitch title="Remind me in Activity" help="Only you see it" initial={dates != null} save={setRemindersAction} />
        </Rows>
      </Section>
    </div></div></main>
  );
}
