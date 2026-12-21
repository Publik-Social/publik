import Link from "next/link";
import type { Metadata } from "next";
import { PageHead, frame, measure } from "@/components/page-frame";
import { PackCard } from "@/components/pack-card";
import { isAuthed } from "@/lib/auth";
import { config } from "@/lib/config";
import { PacksHeader } from "@/lib/packs-header";
import { listMyPacks, listStarterPacks } from "@/lib/starter-packs";

export const metadata: Metadata = { title: "Starter packs" };

const sectionHead = "flex items-baseline justify-between gap-3 border-b border-foreground pb-2.5";
const sectionTitle = "font-display text-[22px] leading-none tracking-[-0.02em]";

/**
 * Starter packs: lists of people to follow in one go. Signed in, she sees
 * the picks that ship with Publik, the packs she made (to share), and a
 * box to open someone else's pack from its link. Visitors see only the
 * packs she made.
 */
export default async function PacksPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const authed = await isAuthed();
  const mine = listMyPacks();
  const picks = listStarterPacks();

  if (!authed) {
    return (
      <main className="min-h-screen pb-24">
        <PacksHeader authed={false} back="/" />
        <div className={`${frame} pt-6 sm:pt-9`}>
          <PageHead title={`Starter packs by ${config.actorName}`} />
          <div className={`${measure} flex flex-col gap-3 pt-6`}>
            {mine.length === 0 ? (
              <p className="py-4 text-[14.5px] text-muted-foreground">No starter packs here yet.</p>
            ) : (
              mine.map((p) => <PackCard key={p.slug} pack={p} href={`/packs/${p.slug}`} />)
            )}
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen pb-24">
      <PacksHeader authed back="/" />
      <div className={`${frame} pt-6 sm:pt-9`}>
        <PageHead title="Starter packs" />
        <div className={`${measure} flex flex-col gap-10 pt-6`}>
          <p className="font-serif text-[19px] leading-[1.45] text-ink-2">
            Lists of people worth following, so your feed doesn&rsquo;t start empty. Follow a whole pack at once, or pick
            people one by one. They can be on Publik, Mastodon or any app that speaks the same open standard.
          </p>

          {error === "pack" && (
            <p role="status" className="rounded-lg border bg-card px-4 py-3 text-[14.5px]">
              Couldn&rsquo;t open that pack. Check the link, or try again in a moment.
            </p>
          )}

          {picks.length > 0 && (
            <section className="flex flex-col gap-3" aria-label="Picks">
              <div className={sectionHead}>
                <h2 className={sectionTitle}>Picks</h2>
                <span className="text-[13.5px] text-muted-foreground">chosen by the Publik team</span>
              </div>
              {picks.map((p) => (
                <PackCard key={p.slug} pack={p} href={`/packs/picks/${p.slug}`} />
              ))}
            </section>
          )}

          <section className="flex flex-col gap-3" aria-label="Your packs">
            <div className={sectionHead}>
              <h2 className={sectionTitle}>Your packs</h2>
              <Link href="/packs/new" className="text-[14px] font-medium text-highlight hover:underline">
                Make a pack
              </Link>
            </div>
            {mine.length === 0 ? (
              <p className="text-[14.5px] text-muted-foreground">
                Make a list of people you think others should follow. It gets its own page you can share; anyone with
                Publik can follow everyone in it at once.
              </p>
            ) : (
              mine.map((p) => <PackCard key={p.slug} pack={p} href={`/packs/${p.slug}`} />)
            )}
          </section>

          <section className="flex flex-col gap-3" aria-label="Open a pack">
            <div className={sectionHead}>
              <h2 className={sectionTitle}>Got a link to a pack?</h2>
            </div>
            <form action="/packs/open" method="get" className="flex h-[46px] items-center gap-2 rounded-lg border bg-card pr-1.5 pl-3 transition focus-within:border-ring/60">
              <input
                name="link"
                type="url"
                required
                placeholder="https://their.site/packs/name"
                aria-label="Link to someone's starter pack"
                autoComplete="off"
                spellCheck={false}
                className="h-full min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:font-serif placeholder:text-muted-foreground placeholder:italic sm:text-[15px]"
              />
              <button type="submit" className="h-8 shrink-0 rounded-lg bg-primary px-3 text-[13.5px] font-medium text-primary-foreground transition hover:opacity-90">
                Open
              </button>
            </form>
          </section>
        </div>
      </div>
    </main>
  );
}
