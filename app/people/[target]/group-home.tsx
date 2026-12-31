import Link from "next/link";
import { ExternalLink, PenLine } from "lucide-react";
import { frame } from "@/components/page-frame";
import { GroupCover } from "@/app/groups/ui";
import { leaveGroupAction } from "@/app/groups/actions";
import { RULES_LINE } from "@/lib/group-words";
import { groupRule } from "@/lib/group-audience";
import { relative } from "@/lib/relative";
import type { RemoteProfile } from "@/lib/remote-profile";

/**
 * A group from another Publik (or any server), as its home for a member:
 * the Reading room look of the group's own page (cover, kicker, masthead,
 * tally), a box to write to it, its conversations, and about, rules and
 * leaving at the side. Not a person's profile: no readers, no Message.
 */
export function GroupHome({
  p,
  header,
  member,
  joinButton,
  isPrivate,
  times,
  now,
  children,
}: {
  now: number;
  p: RemoteProfile;
  header: React.ReactNode;
  /** she's in (her follow was accepted) */
  member: boolean;
  /** Join / Requested / You're in */
  joinButton: React.ReactNode;
  isPrivate: boolean;
  /** when each post on the page was written: for the tally */
  times: string[];
  children: React.ReactNode;
}) {
  const host = (() => {
    try {
      return new URL(p.url ?? p.actorUri).host;
    } catch {
      return null;
    }
  })();
  const { about, rules } = splitRules(p.bio);
  const month = times.filter((t) => now - Date.parse(t) < 30 * 86_400_000).length;
  const newest = times.reduce<string | null>((a, t) => (!a || t > a ? t : a), null);
  const tally = [month > 0 ? `${month} ${month === 1 ? "post" : "posts"} this month` : null, newest ? `active ${relative(newest, now)} ago` : null]
    .filter(Boolean)
    .join(" · ");
  const since = p.joined ? new Date(p.joined).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }) : null;
  const g = { name: p.name, handle: p.handle, private: isPrivate };
  const write = `/compose?to=${encodeURIComponent(p.actorUri)}`;

  return (
    <main className="min-h-screen pb-24">
      {header}
      <div className={`${frame} pt-6 sm:pt-9`}>
        <div className="mx-auto grid max-w-[1040px] grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_260px] lg:gap-10">
          <div className="flex min-w-0 flex-col gap-6">
            <header className="flex flex-col">
              <GroupCover name={p.name} note={since ? `Since ${since}` : undefined} cover={p.header} />
              <p className="mt-5 font-mono text-[11px] tracking-[0.08em] text-highlight uppercase">
                Group{host ? ` · on ${host}` : ""}
                {isPrivate ? " · members only" : ""}
              </p>
              <h1 className="mt-2 font-display text-[34px] leading-none tracking-[-0.02em] sm:text-[40px]">{p.name}</h1>
              {about && <p className="mt-3 whitespace-pre-line font-display text-[19px] leading-[1.4] text-ink-2">{about}</p>}
              <div className="mt-4 h-px bg-foreground" />
              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                <span className="font-mono text-[12px] text-muted-foreground">{[tally || "Nothing here yet", p.header && since && `since ${since}`].filter(Boolean).join(" · ")}</span>
                {joinButton}
              </div>
            </header>

            {(about || rules) && (
              <details className="rounded-(--r-panel) bg-muted/60 px-[18px] py-3.5 text-[13.5px] lg:hidden">
                <summary className="cursor-pointer list-none font-semibold">{rules ? "About and rules" : "About"}</summary>
                {about && <p className="mt-2 whitespace-pre-line text-ink-2">{about}</p>}
                {rules && <p className="mt-3 font-semibold">Rules</p>}
                {rules && <p className="mt-1 whitespace-pre-line text-ink-2">{rules}</p>}
                <p className="mt-3 text-ink-2">{groupRule(g)}</p>
                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
                  <a href={p.url ?? p.actorUri} target="_blank" rel="noopener noreferrer" className="text-highlight hover:underline">
                    Open the group&rsquo;s page
                  </a>
                  {member && (
                    <form action={leaveGroupAction}>
                      <input type="hidden" name="actor_uri" value={p.actorUri} />
                      <button type="submit" className="text-muted-foreground hover:text-destructive hover:underline">
                        Leave group
                      </button>
                    </form>
                  )}
                </div>
              </details>
            )}

            {member && (
              <section aria-label={`Write to ${p.name}`} className="flex flex-col gap-2 rounded-(--r-panel) border bg-card p-3.5">
                <div className="flex items-center gap-3">
                  <Link
                    href={write}
                    scroll={false}
                    className="flex h-11 min-w-0 flex-1 items-center gap-2 rounded-(--r-media) border bg-background px-4 text-[15px] text-muted-foreground transition-colors hover:border-foreground/30"
                  >
                    <PenLine className="size-4 shrink-0" strokeWidth={1.6} />
                    <span className="truncate font-serif text-[17px] italic">Write to {p.name}&hellip;</span>
                  </Link>
                </div>
                <p className="px-1 text-[12.5px] text-muted-foreground">{groupRule(g)}</p>
              </section>
            )}

            <section aria-label="Conversations" className="flex flex-col">
              {children}
            </section>
          </div>

          <aside className="hidden flex-col gap-3.5 lg:flex">
            {about && (
              <details className="rounded-(--r-panel) bg-muted/60 px-[18px] py-4 text-[13.5px]" open>
                <summary className="cursor-pointer list-none text-[13.5px] font-semibold">About</summary>
                <p className="mt-2 whitespace-pre-line text-ink-2">{about}</p>
                <p className="mt-2 text-[12.5px] text-muted-foreground">{p.handle}</p>
              </details>
            )}
            {rules && (
              <details className="rounded-(--r-panel) bg-muted/60 px-[18px] py-4 text-[13.5px]" open>
                <summary className="cursor-pointer list-none font-semibold">Rules</summary>
                <p className="mt-2 whitespace-pre-line text-ink-2">{rules}</p>
              </details>
            )}
            <div className="rounded-(--r-panel) bg-muted/60 px-[18px] py-4 text-[13.5px]">
              <h2 className="font-semibold">Who sees what</h2>
              <p className="mt-2 text-ink-2">{groupRule(g)}</p>
              <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1">
                <a href={p.url ?? p.actorUri} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-highlight hover:underline">
                  Open the group&rsquo;s page <ExternalLink className="size-3.5" />
                </a>
                {member && (
                  <form action={leaveGroupAction}>
                    <input type="hidden" name="actor_uri" value={p.actorUri} />
                    <button type="submit" className="text-muted-foreground hover:text-destructive hover:underline">
                      Leave group
                    </button>
                  </form>
                )}
              </div>
            </div>
          </aside>
        </div>
      </div>
    </main>
  );
}

/** A Publik group's description ends with its rules after a "Rules" line, in its language (federation/groups buildGroupActor). */
function splitRules(bio: string): { about: string; rules: string } {
  const m = RULES_LINE.exec(bio);
  if (!m) return { about: bio.trim(), rules: "" };
  return { about: bio.slice(0, m.index).trim(), rules: bio.slice(m.index + m[0].length).trim() };
}
