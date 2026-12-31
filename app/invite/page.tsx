import Link from "next/link";
import { redirect } from "next/navigation";
import { AppHeader } from "@/components/app-header";
import { InviteCard, ShowCode } from "@/components/invite-friend";
import { PageHead, frame, measure } from "@/components/page-frame";
import { Row, Rows, Section } from "@/components/setting-parts";
import { buttonVariants } from "@/components/ui/button";
import { unreadActivityCounts } from "@/lib/activity";
import { isAuthed } from "@/lib/auth";
import { config } from "@/lib/config";
import { seenTelling } from "@/lib/first-steps";
import { getProfile } from "@/lib/profile";
import { unreadCount } from "@/lib/social";
import { codeFor } from "@/lib/telling";

export const metadata = { title: "Invite friends" };
export const dynamic = "force-dynamic";

/** Every way to bring people here, from one friend to a whole group. */
export default async function InvitePage() {
  if (!(await isAuthed())) redirect("/login");
  seenTelling();
  const profile = getProfile();
  const first = profile.name.split(/\s+/)[0];
  const link = `${config.origin}/follow?invited`;
  return (
    <main className="min-h-screen pb-24">
      <AppHeader handle={config.displayHandle} me={profile} unread={unreadCount()} activity={unreadActivityCounts().total} authed back="/people" folio={{ section: "Invite friends" }} />
      <div className={`${frame} pt-6 sm:pt-9`}>
        <PageHead title="Invite friends" />
        <div className={`${measure} flex flex-col gap-9 pt-6`}>
          <InviteCard link={link} />
          <Section title="Other ways">
            <Rows>
              <Row title="When you’re together" help="Your friend scans a code on your screen.">
                <ShowCode code={codeFor(link)} first={first} avatar={profile.avatarUrl} site={new URL(config.origin).host} />
              </Row>
              <Row title="On Instagram, Facebook or elsewhere" help="A picture with your code, and words to go with it.">
                <Link href="/invite/post" className={buttonVariants({ variant: "secondary", size: "sm" })}>Make a post</Link>
              </Row>
              <Row title="Move together" help="For a group of friends. Pick a day, and start when enough of you say yes.">
                <a href="https://publik.social/together" className={buttonVariants({ variant: "secondary", size: "sm" })}>Start a group</a>
              </Row>
            </Rows>
          </Section>
        </div>
      </div>
    </main>
  );
}
