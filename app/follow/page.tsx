import type { Metadata } from "next";
import Link from "next/link";
import { AppHeader, domainOf } from "@/components/app-header";
import { FollowCta } from "@/components/follow-cta";
import { ReadersSay } from "@/components/readers-say";
import { PhotoGrid } from "@/components/photo-grid";
import { config } from "@/lib/config";
import { emailOn } from "@/lib/email/config";
import { isLocked } from "@/lib/follow-requests";
import { listPostsPaged } from "@/lib/posts";
import { shownIntroductions } from "@/lib/introductions";
import { getProfile } from "@/lib/profile";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const { name, tagline } = getProfile();
  return { title: `Follow ${name}`, description: tagline || `New essays and notes from ${name}, wherever you like to read.` };
}

/** /follow: the follow box as a page of its own, a link to share anywhere (Instagram, a newsletter, a poster). /subscribe leads here too. */
export default async function FollowPage({ searchParams }: { searchParams: Promise<{ invited?: string }> }) {
  const invited = (await searchParams).invited !== undefined;
  const profile = getProfile();
  const first = profile.name.split(/\s+/)[0];
  const domain = domainOf(config.displayHandle);
  // what anyone may see, so people who come from elsewhere recognise her
  const photos = listPostsPaged("photo", 3, { visitor: true }).posts.filter((p) => p.media.length > 0);
  const readers = shownIntroductions(3);
  const beside = readers.length > 0 || photos.length > 0;
  const lately = (
    <section aria-label="Latest photos" className="min-w-0">
      <h2 className="mb-4 font-serif text-[27px] leading-tight tracking-[-0.02em]">Lately</h2>
      <PhotoGrid posts={photos} />
    </section>
  );
  return (
    <>
      <AppHeader handle={config.displayHandle} me={profile} bare back="/" folio={{ section: "Follow" }} />
      <main className={`mx-auto w-full px-(--gutter) pt-8 pb-24 sm:pt-[72px] ${beside ? "max-w-[calc(1040px+2*var(--gutter))]" : "max-w-[calc(520px+2*var(--gutter))]"}`}>
        <div className={beside ? "grid gap-11 lg:grid-cols-2 lg:gap-[88px]" : ""}>
          <div className="min-w-0">
            <FollowCta handle={config.displayHandle} name={profile.name} avatar={profile.avatarUrl} domain={domain} approves={isLocked()} byEmail={emailOn()} invited={invited} look="page" tagline={profile.tagline} className="" />
            {!invited && (
              <Link href="/" className="mt-3 inline-block text-[14px] font-medium underline decoration-border underline-offset-4 hover:decoration-current">
                See {first}&rsquo;s page first
              </Link>
            )}
          </div>
          {readers.length > 0 ? <ReadersSay all={readers} className="max-lg:border-t max-lg:pt-8 lg:pt-1" /> : photos.length > 0 && lately}
        </div>
        {readers.length > 0 && photos.length > 0 && <div className="mt-14 border-t pt-8 sm:mt-20">{lately}</div>}
      </main>
    </>
  );
}
