import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ActorAvatar } from "@/components/actor-avatar";
import { AppHeader } from "@/components/app-header";
import { EmailSignup } from "@/components/follow-cta";
import { config } from "@/lib/config";
import { emailOn } from "@/lib/email/config";
import { getProfile } from "@/lib/profile";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const { name } = getProfile();
  return { title: `${name}’s essays by email`, description: `New essays from ${name}, in full, in your inbox.` };
}

/** /subscribe: only the sign-up for essays by email, as a link to share. */
export default async function SubscribePage() {
  // the link may be out there after she turns it off: the follow box has the other ways
  if (!emailOn()) redirect("/#follow");
  const profile = getProfile();
  const first = profile.name.split(/\s+/)[0];
  return (
    <>
      <AppHeader handle={config.displayHandle} me={profile} bare back="/" folio={{ section: "Essays by email" }} />
      <main className="mx-auto w-full max-w-[520px] px-(--gutter) pt-9 pb-24 sm:pt-14">
        <ActorAvatar src={profile.avatarUrl} name={profile.name} handle={config.displayHandle} size={72} />
        <h1 className="mt-5 font-display text-[44px] leading-[0.98] tracking-[-0.022em] text-balance sm:text-[54px]">{first}, in your inbox.</h1>
        <p className="mt-4 font-serif text-[19px] leading-[1.45] text-ink-2">
          {profile.tagline || `New essays from ${profile.name}, in full, as they’re published.`}
        </p>
        <div className="mt-4">
          <EmailSignup first={first} />
        </div>
        <p className="mt-8 border-t pt-4 text-[13px] leading-[1.55] text-muted-foreground">
          No account, no password. Your address is only used to send {first}&rsquo;s essays. Nobody tracks what you open, and every email has a link to
          unsubscribe, which deletes your address.
        </p>
        <Link href="/" className="mt-5 inline-block border-b border-current pb-px text-[14px] font-medium text-ink-2">
          Read {first}&rsquo;s page first
        </Link>
      </main>
    </>
  );
}
