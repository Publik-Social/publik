"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Plus } from "lucide-react";
import { ActorAvatar } from "@/components/actor-avatar";
import { StoryViewer, type StoryItem } from "@/components/story-viewer";
import { fieldLink } from "@/lib/profile-links";

const SEEN_KEY = "publik:stories-seen-until";

/**
 * Her page's masthead in the Profile pane (design round 3): the arch
 * avatar, her name in the display face, domain, bio in the reading
 * serif, and the counts between two hairlines. The aurora ring on the
 * avatar means "live stories". It goes grey once
 * they've all been watched and disappears when none are live. Tapping
 * plays them; the + badge starts a new one.
 * Seen state is per browser (localStorage), since she is the only viewer.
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
  visitor = false,
  fields = [],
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
  stats?: { posts: number; readers: number; following: number };
  /** the public view: no story badge or Edit page; a Follow button that jumps to the follow box */
  visitor?: boolean;
  /** her profile fields (Website …), one quiet line under the bio */
  fields?: { name: string; value: string }[];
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
      {/* the mock's .prof: avatar | kicker, name, address, bio; Edit page pinned top right */}
      <div className="relative grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-[18px] gap-y-4 pt-1.5 pb-6 sm:gap-x-[26px] sm:pt-1">
        <div className="relative row-span-1 sm:row-span-2">
          {live ? (
            <button
              type="button"
              onClick={watch}
              aria-label={`Watch your ${count === 1 ? "story" : `${count} stories`}${unseen ? " (new)" : ""}`}
              className={`block transition-transform active:scale-95 ${unseen ? "story-ring" : "story-ring-seen"}`}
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
          {!visitor && (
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
          {tagline && <p className="text-[10.5px] font-medium tracking-[0.16em] text-highlight uppercase">{tagline}</p>}
          <Link
            href={visitor ? "/" : "/profile"}
            className="mt-2 block font-display text-[42px] leading-[0.95] tracking-[-0.022em] hover:underline hover:decoration-1 hover:underline-offset-[6px] sm:text-[58px] sm:whitespace-nowrap"
          >
            {name}
          </Link>
          <p className="mt-2.5 flex items-baseline gap-3 text-[13.5px] font-medium text-foreground">
            {domain}
            {!visitor && (
              <Link href="/settings" className="text-[13px] text-muted-foreground underline decoration-1 underline-offset-[3px] hover:text-foreground sm:hidden">
                Edit page
              </Link>
            )}
          </p>
        </div>
        {bio && (
          <p className="col-span-2 max-w-[38ch] font-serif text-[16.5px] leading-[1.45] text-pretty whitespace-pre-line text-ink-2 sm:col-span-1 sm:col-start-2 sm:-mt-1 sm:text-[18px]">
            {bio}
          </p>
        )}
        {fields.length > 0 && (
          <dl className="col-span-2 flex flex-wrap gap-x-5 gap-y-1 text-[13px] sm:col-span-1 sm:col-start-2 sm:-mt-1.5">
            {fields.map((f, i) => {
              const link = fieldLink(f.value);
              return (
                <div key={i} className="flex min-w-0 gap-1.5">
                  <dt className="text-muted-foreground">{f.name}</dt>
                  <dd className="min-w-0 truncate font-medium">
                    {link ? (
                      <a href={link.href} rel="me nofollow noopener noreferrer" target="_blank" className="text-highlight hover:underline">
                        {link.label}
                      </a>
                    ) : (
                      f.value
                    )}
                  </dd>
                </div>
              );
            })}
          </dl>
        )}
        {visitor ? (
          <a
            href="#follow"
            className="absolute top-0 right-0 flex h-[38px] items-center rounded-lg bg-primary px-4 text-[14px] font-medium text-primary-foreground transition hover:opacity-90 max-sm:static max-sm:col-span-2 max-sm:w-fit"
          >
            Follow
          </a>
        ) : (
          <Link
            href="/settings"
            className="absolute top-0 right-0 flex h-[38px] items-center rounded-lg border border-foreground px-4 text-[14px] font-medium transition-colors hover:bg-muted max-sm:hidden"
          >
            Edit page
          </Link>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-x-[26px] gap-y-1 border-y py-3 text-[13px] text-muted-foreground max-sm:gap-x-3.5 max-sm:text-[12.5px]">
        {stats && (
          <>
            <span>
              <b className="mr-1 font-semibold text-foreground tabular-nums">{stats.posts}</b>
              {stats.posts === 1 ? "post" : "posts"}
            </span>
            <span>
              <b className="mr-1 font-semibold text-foreground tabular-nums">{stats.readers}</b>
              {stats.readers === 1 ? "reader" : "readers"}
            </span>
            <span>
              <b className="mr-1 font-semibold text-foreground tabular-nums">{stats.following}</b>following
            </span>
          </>
        )}
        {live && (
          <button type="button" onClick={watch} className="flex items-center font-medium text-highlight hover:underline sm:ml-auto">
            <span aria-hidden className="mr-[7px] inline-block size-1.5 rounded-full" style={{ background: "var(--story-ring)" }} />
            {count === 1 ? "1 story today" : `${count} stories today`}
          </button>
        )}
      </div>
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
