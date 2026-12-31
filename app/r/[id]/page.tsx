import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AppHeader, domainOf } from "@/components/app-header";
import { FollowCta } from "@/components/follow-cta";
import { Person } from "@/components/person";
import { ShareButton } from "@/components/share-button";
import { buttonVariants } from "@/components/ui/button";
import { isAuthed } from "@/lib/auth";
import { config } from "@/lib/config";
import { emailOn, siteOrigin } from "@/lib/email/config";
import { isLocked } from "@/lib/follow-requests";
import { introduction, introductionsOn, introductionUri } from "@/lib/introductions";
import { getProfile } from "@/lib/profile";

type Props = { params: Promise<{ id: string }> };
export const dynamic = "force-dynamic";

const find = async (params: Props["params"]) => {
  const it = introduction((await params).id);
  return it && ((it.state === "shown" && introductionsOn()) || (await isAuthed())) ? it : null;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const it = await find(params);
  if (!it) return {};
  const title = `${it.name} introduces ${getProfile().name}`;
  return { title, description: it.words, robots: { index: false }, openGraph: { title, description: it.words, ...(it.essay?.cover && { images: [{ url: `${siteOrigin()}/api/media/${it.essay.cover}` }] }) } };
}

/** A reader's introduction, to send to a friend: who it's from, their words, one essay, and the follow box. */
export default async function IntroductionPage({ params }: Props) {
  const it = await find(params);
  if (!it) notFound();
  const profile = getProfile();
  const title = `${it.name} introduces ${profile.name}`;
  const host = it.url && new URL(it.url).hostname.replace(/^www\./, "");
  return (
    <>
      <AppHeader handle={config.displayHandle} me={profile} bare back="/" folio={{ section: "Introduction" }} />
      <main className="mx-auto w-full max-w-[calc(760px+2*var(--gutter))] px-(--gutter) pt-[30px] pb-24 sm:pt-16">
        <div className="flex items-center justify-between gap-4">
          <h1 className="min-w-0">
            <Person
              src={it.face ? `/r/${it.id}/face` : null}
              size={68}
              name={<span className="text-[16px] sm:text-[18px]">{title}</span>}
              line={
                (it.about || host) && (
                  <>
                    {it.about}
                    {it.about && host && ", "}
                    {host && (
                      <a href={it.url!} rel="nofollow noopener noreferrer" target="_blank" className="underline underline-offset-[3px] hover:text-foreground">
                        {host}
                      </a>
                    )}
                  </>
                )
              }
            />
          </h1>
          <ShareButton url={introductionUri(it.id)} title={title} />
        </div>
        <blockquote className={`mt-6 font-serif tracking-[-0.02em] break-words whitespace-pre-line text-pretty sm:mt-8 ${it.words.length > 260 ? "text-[23px] leading-[1.35] sm:text-[29px]" : "text-[35px] leading-[1.14] sm:text-[52px]"}`}>{it.words}</blockquote>
        {it.essay && (
          <section aria-label="Read this first" className="mt-9 sm:mt-12">
            <p className="text-[14px] text-muted-foreground">{it.name.split(/\s+/)[0]} says, read this first</p>
            <Link href={`/a/${it.essay.slug}`} className={`group block ${it.essay.cover ? "mt-3" : "mt-4 border-t pt-5"}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {it.essay.cover && <img src={`/api/media/${it.essay.cover}`} alt="" className="h-[230px] w-full rounded-[20px] bg-muted object-cover sm:h-[400px]" />}
              <span className={`flex flex-wrap items-end justify-between gap-x-6 gap-y-4 ${it.essay.cover ? "mt-4" : ""}`}>
                <span className="block min-w-0 sm:flex-1">
                  <span className="block font-serif text-[30px] leading-[1.1] tracking-[-0.02em] text-balance group-hover:underline group-hover:decoration-1 group-hover:underline-offset-4 sm:text-[38px]">{it.essay.title}</span>
                  <span className="mt-1.5 block font-serif text-[18px] leading-[1.45] text-ink-2">{it.essay.subtitle || `By ${profile.name}`}</span>
                </span>
                <span className={buttonVariants({ size: "lg" })}>Read it</span>
              </span>
            </Link>
          </section>
        )}
        <FollowCta handle={config.displayHandle} name={profile.name} avatar={profile.avatarUrl} domain={domainOf(config.displayHandle)} approves={isLocked()} byEmail={emailOn()} look="slim" className="mt-10 rounded-none! border-t pt-8 sm:mt-12" />
      </main>
    </>
  );
}
