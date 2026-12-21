import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHead, frame, measure } from "@/components/page-frame";
import { PackView } from "@/components/pack-view";
import { isAuthed } from "@/lib/auth";
import { config } from "@/lib/config";
import { PacksHeader } from "@/lib/packs-header";
import { followStates, getMyPack } from "@/lib/starter-packs";
import { CopyLink } from "@/components/copy-link";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const pack = getMyPack((await params).slug);
  if (!pack) return {};
  return {
    title: `${pack.title}, a starter pack by ${config.actorName}`,
    description: pack.description ?? `${pack.people.length} people worth following.`,
  };
}

/**
 * A pack she made. Public: anyone can see who's in it. Signed in, she can
 * follow everyone, edit it and copy its link to share.
 */
export default async function MyPackPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ followed?: string; failed?: string; error?: string; skipped?: string }>;
}) {
  const { slug } = await params;
  const pack = getMyPack(slug);
  if (!pack) notFound();
  const authed = await isAuthed();
  const link = `${config.origin}/packs/${slug}`;
  return (
    <main className="min-h-screen pb-24">
      <PacksHeader authed={authed} back="/packs" detail={pack.title} />
      <div className={`${frame} pt-6 sm:pt-9`}>
        <PageHead title={pack.title} aside={`${pack.people.length} ${pack.people.length === 1 ? "person" : "people"}`} />
        <div className={`${measure} pt-4`}>
          <p className="text-[14px] text-muted-foreground">
            A starter pack by <Link href="/" className="text-foreground hover:underline">{config.actorName}</Link>{" "}
            <span className="text-muted-foreground">{config.displayHandle}</span>
          </p>
          {authed && (
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <CopyLink link={link} />
              <a href={`/packs/${slug}/edit`} className="flex h-8 items-center rounded-lg border px-3 text-[13.5px] text-ink-2 transition-colors hover:border-foreground hover:text-foreground">
                Edit pack
              </a>
            </div>
          )}
        </div>
        <PackView
          pack={pack}
          states={authed ? followStates() : new Map()}
          back={`/packs/${slug}`}
          hidden={{ source: "mine", slug }}
          authed={authed}
          notice={await searchParams}
        />
        {!authed && (
          <p className={`${measure} pt-6 text-[14px] leading-relaxed text-muted-foreground`}>
            Follow anyone here from your own app, like Mastodon or Publik: open their name, or search for their address
            in your app. If you use Publik, paste this page&rsquo;s link under Starter packs to follow everyone at once.
          </p>
        )}
      </div>
    </main>
  );
}
