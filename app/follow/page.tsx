import type { Metadata } from "next";
import Link from "next/link";
import { AppHeader, domainOf } from "@/components/app-header";
import { FollowCta } from "@/components/follow-cta";
import { PhotoGrid } from "@/components/photo-grid";
import { config } from "@/lib/config";
import { emailOn } from "@/lib/email/config";
import { isLocked } from "@/lib/follow-requests";
import { listPostsPaged } from "@/lib/posts";
import { getProfile } from "@/lib/profile";

export const dynamic = "force-dynamic";

export async function generateMetadata(): Promise<Metadata> {
  const { name, tagline } = getProfile();
  return { title: `Follow ${name}`, description: tagline || `New essays and notes from ${name}, wherever you like to read.` };
}

/** /follow: the follow box as a page of its own, a link to share anywhere (Instagram, a newsletter, a poster). /subscribe leads here too. */
export default function FollowPage() {
  const profile = getProfile();
  const first = profile.name.split(/\s+/)[0];
  const domain = domainOf(config.displayHandle);
  // what anyone may see, so people who come from elsewhere recognise her
  const photos = listPostsPaged("photo", 3, { visitor: true }).posts.filter((p) => p.media.length > 0);
  return (
    <>
      <AppHeader handle={config.displayHandle} me={profile} bare back="/" folio={{ section: "Follow" }} />
      <main className="mx-auto w-full max-w-[calc(var(--measure)+2*var(--gutter))] px-(--gutter) pt-7 pb-24 sm:pt-12">
        <h1 className="sr-only">Follow {profile.name}</h1>
        <FollowCta handle={config.displayHandle} name={profile.name} avatar={profile.avatarUrl} domain={domain} approves={isLocked()} byEmail={emailOn()} className="" />
        {photos.length > 0 && (
          <section aria-label="Latest photos" className="mt-10">
            <h2 className="mb-3.5 border-b pb-2 font-serif text-[22px] leading-[26px] tracking-[-0.015em]">Lately</h2>
            <PhotoGrid posts={photos} />
          </section>
        )}
        <Link href="/" className="mt-6 inline-block border-b border-current pb-px text-[14px] font-medium text-ink-2">
          See {first}&rsquo;s page first
        </Link>
      </main>
    </>
  );
}
