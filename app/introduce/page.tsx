import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AppHeader } from "@/components/app-header";
import { listPublicArticles } from "@/lib/articles";
import { isAuthed } from "@/lib/auth";
import { commenter } from "@/lib/comments";
import { config } from "@/lib/config";
import { introductionsOn } from "@/lib/introductions";
import { getProfile } from "@/lib/profile";
import { openSeries } from "@/lib/series";
import { IntroduceForm } from "./introduce-form";

export const dynamic = "force-dynamic";

export function generateMetadata(): Metadata {
  return { title: `Introduce ${getProfile().name}`, robots: { index: false } };
}

/** /introduce: a reader says in their own words why a friend should read her. */
export default async function IntroducePage({ searchParams }: { searchParams: Promise<{ essay?: string }> }) {
  if (!introductionsOn() && !(await isAuthed())) notFound();
  const profile = getProfile();
  const first = profile.name.split(/\s+/)[0];
  const { essay } = await searchParams;
  // the one they came from first, then where she'd start somebody, then the newest
  const start = openSeries().find((s) => s.kind === "start")?.essays.map((e) => e.id) ?? [];
  const rank = (id: string) => (id === essay ? -1 : start.includes(id) ? start.indexOf(id) : start.length);
  const essays = listPublicArticles(500)
    .map((a) => ({ id: a.id, title: a.title, cover: a.cover_media_id }))
    .sort((a, b) => rank(a.id) - rank(b.id));
  const who = await commenter(false);
  return (
    <>
      <AppHeader handle={config.displayHandle} me={profile} bare back="/" folio={{ section: "Introduce" }} />
      <main className="mx-auto w-full max-w-[calc(1040px+2*var(--gutter))] px-(--gutter) pt-7 pb-24 sm:pt-[60px]">
        <h1 className="font-serif text-[44px] leading-none tracking-[-0.03em] text-balance sm:text-[60px]">Introduce {first}</h1>
        <p className="mt-3 mb-8 max-w-[520px] font-serif text-[19px] leading-[1.45] text-ink-2 sm:mb-10">You get a page to send to friends. {first} reads it first, and may show it beside the sign-up.</p>
        <IntroduceForm writer={profile.name} first={first} essays={essays} essay={essays.some((e) => e.id === essay) ? essay! : ""} known={who.is === "known" ? who.name : null} />
      </main>
    </>
  );
}
