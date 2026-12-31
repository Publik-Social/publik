import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AppHeader, domainOf } from "@/components/app-header";
import { FollowCta } from "@/components/follow-cta";
import { HeaderFollow } from "@/components/header-follow";
import { frame } from "@/components/page-frame";
import { Person } from "@/components/person";
import { Parts } from "@/components/series-parts";
import { buttonVariants } from "@/components/ui/button";
import { unreadActivityCounts } from "@/lib/activity";
import { isAuthed } from "@/lib/auth";
import { config } from "@/lib/config";
import { emailOn } from "@/lib/email/config";
import { isLocked } from "@/lib/follow-requests";
import { getProfile } from "@/lib/profile";
import { seriesBySlug } from "@/lib/series";
import { unreadCount } from "@/lib/social";

type Props = { params: Promise<{ slug: string }> };

const find = async (params: Props["params"]) => {
  const s = seriesBySlug((await params).slug);
  return s && s.essays.length > 0 ? s : null;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const s = await find(params);
  if (!s) return {};
  const profile = getProfile();
  const cover = s.essays.find((e) => e.cover)?.cover;
  const origin = config.origin.replace(/\/$/, "");
  return {
    title: s.name,
    description: s.line || s.essays.map((e) => e.title).join(", ").slice(0, 200),
    alternates: { canonical: `${origin}/series/${s.slug}` },
    openGraph: { type: "website", title: s.name, siteName: profile.name, ...(s.line && { description: s.line }), ...(cover && { images: [{ url: `${origin}/api/media/${cover}` }] }) },
  };
}

/** A series, a subject, or Start here: what it is, and the essays in it. */
export default async function SeriesPage({ params }: Props) {
  const s = await find(params);
  if (!s) notFound();
  const authed = await isAuthed();
  const profile = getProfile();
  const first = profile.name.split(/\s+/)[0];
  const parts = s.kind === "series";
  const cover = s.essays.find((e) => e.cover)?.cover;
  return (
    <div className="min-h-screen pb-24">
      <AppHeader
        handle={config.displayHandle}
        me={profile}
        authed={authed}
        {...(authed && { unread: unreadCount(), activity: unreadActivityCounts().total })}
        back="/"
        folio={{ section: { series: "Series", subject: "Subject", start: "Essays" }[s.kind] }}
        action={
          authed ? (
            <Link href={`/manage/essays/series/${s.id}`} className={buttonVariants({ variant: "secondary" })}>
              Edit
            </Link>
          ) : (
            <HeaderFollow first={first} />
          )
        }
      />
      <main className={`${frame} pt-5 sm:pt-14`}>
        <div className={cover ? "grid gap-6 lg:grid-cols-[440px_1fr] lg:items-start lg:gap-16" : "mx-auto max-w-[760px]"}>
          {cover && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={`/api/media/${cover}`} alt="" className="h-[340px] w-full rounded-[20px] bg-muted object-cover sm:h-[420px] lg:sticky lg:top-24 lg:h-[min(640px,calc(100dvh-140px))]" />
          )}
          <div className="min-w-0">
            <h1 className="font-serif text-[48px] leading-none tracking-[-0.03em] text-balance break-words sm:text-[72px]">{s.name}</h1>
            {s.line && <p className="mt-3.5 font-serif text-[20px] leading-[1.4] text-pretty text-ink-2 sm:mt-4 sm:text-[23px]">{s.line}</p>}
            <Link href="/" className="mt-5 inline-block">
              <Person src={profile.avatarUrl} name={profile.name} line={parts ? `${count(s.essays.length, "part")}, ${s.essays.reduce((n, e) => n + e.minutes, 0)} minutes` : count(s.essays.length, "essay")} />
            </Link>
            <div className="mt-5 border-t sm:mt-6">
              <Parts series={s} />
            </div>
            {parts && (
              <Link href={`/a/${s.essays[0].slug}`} className={buttonVariants({ size: "lg", className: "mt-3" })}>
                Start with part 1
              </Link>
            )}
          </div>
        </div>
        {!authed && <FollowCta handle={config.displayHandle} name={profile.name} avatar={profile.avatarUrl} domain={domainOf(config.displayHandle)} approves={isLocked()} byEmail={emailOn()} className="mx-auto mt-14 max-w-(--measure) sm:mt-20" />}
      </main>
    </div>
  );
}

const count = (n: number, what: string) => `${n} ${what}${n === 1 ? "" : "s"}`;
