"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Plus, Settings } from "lucide-react";
import { ActorAvatar } from "@/components/actor-avatar";
import { StoryViewer, type StoryItem } from "@/components/story-viewer";

const SEEN_KEY = "publik:stories-seen-until";

/**
 * Her page's masthead in the Profile pane (design round 3): the arch
 * avatar, her name in the display face, domain, bio in the reading
 * serif, and the counts between two hairlines. The aurora ring on the
 * avatar means "live stories": it stays in colour while any is live, even
 * once watched (a grey ring read as "no story"), and disappears when none
 * are. Tapping plays from the first unwatched one; the + badge starts a
 * new one. Seen state is per browser (localStorage).
 */
export function StoryAvatar({
  stories,
  name,
  handle,
  avatarSrc,
  bio = "",
  tagline = "",
  now,
  stats,
  readers,
  following,
  tally,
  visitor = false,
  person = false,
  action,
  extra,
  aside,
  banner,
  remote = false,
}: {
  /** live stories, oldest first */
  stories: StoryItem[];
  name: string;
  handle: string;
  avatarSrc?: string | null;
  bio?: string;
  /** the kicker above her name ("Writer · Stockholm") */
  tagline?: string;
  now: number;
  /** the counts between the rules (readers = her followers) */
  stats?: { posts: number | null; readers: number | null; following: number | null };
  /** the readers count as a button that opens the Readers list (signed in), in place of the plain count */
  readers?: React.ReactNode;
  /** the following count as a button that opens who they follow, in place of the plain count */
  following?: React.ReactNode;
  /** the public page's colophon line between the rules ("4 essays · 3 notes · since 2026"), shown instead of stats */
  tally?: string;
  /** the public view: no story badge or settings cog; a Follow button that jumps to the follow box */
  visitor?: boolean;
  /** someone else's profile (signed in): no story badge or cog, the name isn't a link */
  person?: boolean;
  /** top right, in place of the cog or the visitor's Follow (Follow on someone's profile) */
  action?: React.ReactNode;
  /** under the bio: their links, joined date */
  extra?: React.ReactNode;
  /** at the right end of the counts line ("Visit mira.se") */
  aside?: React.ReactNode;
  /** the wide header image (Settings), a rounded band above the masthead */
  banner?: string | null;
  /** remote images: don't leak her page URL to their server */
  remote?: boolean;
}) {
  const [seenUntil, setSeenUntil] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [open, setOpen] = useState<number | null>(null);

  useEffect(() => {
    // read after mount: the server can't know, and SSR must match the first paint
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSeenUntil(localStorage.getItem(SEEN_KEY));
    setReady(true);
  }, []);

  const onSeen = useCallback((s: StoryItem) => {
    setSeenUntil((prev) => {
      if (prev && prev >= s.published_at) return prev;
      localStorage.setItem(SEEN_KEY, s.published_at);
      return s.published_at;
    });
  }, []);

  const firstUnseen = stories.findIndex((s) => !seenUntil || s.published_at > seenUntil);
  const live = stories.length > 0;
  const unseen = live && (!ready || firstUnseen !== -1);
  const count = stories.length;

  const avatar = <ActorAvatar src={avatarSrc} name={name} handle={handle} size={108} />;
  const avatarPhone = <ActorAvatar src={avatarSrc} name={name} handle={handle} size={84} />;
  const watch = () => setOpen(firstUnseen === -1 ? 0 : firstUnseen);
  const domain = handle.split("@").filter(Boolean).pop() ?? handle;

  return (
    <div>
      {banner && (
        <div className="mb-5 h-28 w-full overflow-hidden rounded-(--r-media) bg-muted sm:mb-6 sm:h-40">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={banner} alt="" className="h-full w-full object-cover" {...(remote ? { referrerPolicy: "no-referrer" as const } : {})} />
        </div>
      )}
      {/* the mock's .prof: avatar | kicker, name, address, bio; settings cog pinned top right */}
      <div className="relative grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-[18px] gap-y-4 pt-1.5 pb-6 sm:gap-x-[26px] sm:pt-1">
        <div className="relative row-span-1 sm:row-span-2">
          {live ? (
            <button
              type="button"
              onClick={watch}
              aria-label={`Watch your ${count === 1 ? "story" : `${count} stories`}${unseen ? " (new)" : ""}`}
              className="story-ring block transition-transform active:scale-95"
              style={{ padding: 3 }}
            >
              <span className="block max-sm:hidden" style={{ borderWidth: 3 }}>
                {avatar}
              </span>
              <span className="block sm:hidden">{avatarPhone}</span>
            </button>
          ) : (
            <>
              <span className="max-sm:hidden">{avatar}</span>
              <span className="sm:hidden">{avatarPhone}</span>
            </>
          )}
          {!visitor && !person && (
          <Link
            href="/compose?kind=story"
            aria-label="New story"
            title="New story"
            className="absolute -right-2 -bottom-1.5 flex size-7 items-center justify-center rounded-full border-[3px] border-background bg-primary text-primary-foreground transition-transform hover:scale-110"
          >
            <Plus className="size-3.5" strokeWidth={1.8} />
          </Link>
          )}
        </div>
        <div className="min-w-0 sm:pr-28">
          {tagline && <p className="font-mono text-[11px] font-medium tracking-[0.06em] text-highlight uppercase">{tagline}</p>}
          {person ? (
            <h1 className="mt-2 block font-display text-[42px] leading-[0.95] tracking-[-0.022em] break-words sm:text-[58px]">{name}</h1>
          ) : (
            <Link
              href={visitor ? "/" : "/profile"}
              className="mt-2 block font-display text-[42px] leading-[0.95] tracking-[-0.022em] hover:underline hover:decoration-1 hover:underline-offset-[6px] sm:text-[58px] sm:whitespace-nowrap"
            >
              {name}
            </Link>
          )}
          <p className="mt-2.5 flex items-center gap-2 text-[14px] font-medium text-foreground">
            {/* visitors see the domain; the owner sees the whole address people follow */}
            {visitor ? domain : handle}
            {!visitor && !person && (
              <Link
                href="/settings"
                aria-label="Settings"
                title="Settings"
                className="-my-1.5 flex size-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground sm:hidden"
              >
                <Settings className="size-[17px]" strokeWidth={1.5} />
              </Link>
            )}
          </p>
        </div>
        {bio && (
          <p
            className={`col-span-2 max-w-[38ch] font-serif text-[16.5px] leading-[1.45] text-pretty whitespace-pre-line text-ink-2 sm:col-span-1 sm:col-start-2 sm:-mt-1 sm:text-[18px] ${visitor ? "sm:max-w-[560px]" : ""}`}
          >
            {bio}
          </p>
        )}
        {extra && <div className="col-span-2 min-w-0 sm:col-span-1 sm:col-start-2">{extra}</div>}
        {action ? (
          <div className="absolute top-0 right-0 max-sm:static max-sm:col-span-2 max-sm:w-fit">{action}</div>
        ) : visitor ? (
          <a
            href="#follow"
            className="absolute top-0 right-0 flex h-[38px] items-center rounded-lg bg-primary px-4 text-[14.5px] font-medium text-primary-foreground transition hover:opacity-90 max-sm:static max-sm:col-span-2 max-sm:w-fit"
          >
            Follow
          </a>
        ) : (
          <Link
            href="/settings"
            aria-label="Settings"
            title="Settings"
            className="absolute top-0 right-0 flex size-[38px] items-center justify-center rounded-lg text-ink-2 transition-colors hover:bg-muted hover:text-foreground max-sm:hidden"
          >
            <Settings className="size-[19px]" strokeWidth={1.4} />
          </Link>
        )}
      </div>
      {/* nothing to count (no public posts, no stories): no empty pair of rules */}
      {(tally || stats || live || aside) && (
        <div className="flex flex-wrap items-center gap-x-[26px] gap-y-1 border-y py-3 text-[13.5px] text-muted-foreground max-sm:gap-x-3.5 max-sm:text-[13.5px]">
          {tally ? (
            <span className="font-mono text-[11px] font-medium tracking-[0.06em] text-ink-2 uppercase tabular-nums">{tally}</span>
          ) : stats && (
            <>
              {stats.posts != null && (
                <span>
                  <b className="mr-1 font-semibold text-foreground tabular-nums">{stats.posts}</b>
                  {stats.posts === 1 ? "post" : "posts"}
                </span>
              )}
              {readers ??
                (stats.readers != null && (
                  <span>
                    <b className="mr-1 font-semibold text-foreground tabular-nums">{stats.readers}</b>
                    {stats.readers === 1 ? "reader" : "readers"}
                  </span>
                ))}
              {following ??
                (stats.following != null && (
                  <span>
                    <b className="mr-1 font-semibold text-foreground tabular-nums">{stats.following}</b>following
                  </span>
                ))}
            </>
          )}
          {live && (
            <button type="button" onClick={watch} className="flex items-center font-medium text-highlight hover:underline sm:ml-auto">
              <span aria-hidden className="mr-[7px] inline-block size-1.5 rounded-full" style={{ background: "var(--story-ring)" }} />
              {count === 1 ? "1 story today" : `${count} stories today`}
            </button>
          )}
          {aside && <span className={live ? "" : "sm:ml-auto"}>{aside}</span>}
        </div>
        )}
      {open !== null && (
        <StoryViewer
          stories={stories}
          startAt={open}
          name={name}
          handle={handle}
          avatarSrc={avatarSrc}
          now={now}
          onSeen={onSeen}
          onClose={() => setOpen(null)}
        />
      )}
    </div>
  );
}
