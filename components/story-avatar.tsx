"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Plus } from "lucide-react";
import { ActorAvatar } from "@/components/actor-avatar";
import { StoryViewer, type StoryItem } from "@/components/story-viewer";

const SEEN_KEY = "publik:stories-seen-until";

/**
 * Her identity at the top of the Profile pane, Instagram-style: the
 * gradient ring on the avatar means "live stories". It goes grey once
 * they've all been watched and disappears when none are live. Tapping
 * plays them; the + badge starts a new one.
 * Seen state is per browser (localStorage), since she is the only viewer.
 */
export function StoryAvatar({
  stories,
  name,
  handle,
  avatarSrc,
  now,
}: {
  /** live stories, oldest first */
  stories: StoryItem[];
  name: string;
  handle: string;
  avatarSrc?: string | null;
  now: number;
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

  const avatar = <ActorAvatar src={avatarSrc} name={name} handle={handle} size={live ? 59 : 64} />;

  return (
    <div className="flex items-center gap-3.5 px-1">
      <div className="relative shrink-0">
        {live ? (
          <button
            type="button"
            onClick={() => setOpen(firstUnseen === -1 ? 0 : firstUnseen)}
            aria-label={`Watch your ${count === 1 ? "story" : `${count} stories`}${unseen ? " (new)" : ""}`}
            className={`block rounded-full transition-transform active:scale-95 ${unseen ? "story-ring" : "story-ring-seen"}`}
          >
            <span className="block rounded-full">{avatar}</span>
          </button>
        ) : (
          avatar
        )}
        <Link
          href="/compose?kind=story"
          aria-label="New story"
          title="New story"
          className="absolute -right-0.5 -bottom-0.5 flex size-6 items-center justify-center rounded-full border-2 border-background bg-primary text-primary-foreground transition-transform hover:scale-110"
        >
          <Plus className="size-3.5" strokeWidth={3} />
        </Link>
      </div>
      <div className="min-w-0">
        <p className="truncate text-[17px] font-bold leading-tight tracking-tight">{name}</p>
        <p className="truncate text-[13px] text-muted-foreground">{handle}</p>
        <p className="mt-0.5 text-[12px] text-muted-foreground">
          {live ? (
            <button type="button" onClick={() => setOpen(firstUnseen === -1 ? 0 : firstUnseen)} className="hover:text-foreground">
              {count === 1 ? "1 story" : `${count} stories`} live · only you can see {count === 1 ? "it" : "them"}
            </button>
          ) : (
            "No story right now"
          )}
        </p>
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
