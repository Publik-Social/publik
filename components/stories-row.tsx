"use client";

import { useCallback, useEffect, useState } from "react";
import { ActorAvatar } from "@/components/actor-avatar";
import { StoryViewer, type StoryItem } from "@/components/story-viewer";

export type StoryGroup = {
  actorUri: string;
  name: string;
  handle: string;
  avatar: string | null;
  /** oldest first */
  stories: StoryItem[];
};

const SEEN_KEY = "publik:remote-stories-seen";

function readSeen(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(SEEN_KEY) ?? "{}") as Record<string, string>;
  } catch {
    return {};
  }
}

/**
 * Stories from the Publik people she follows, at the top of the Feed.
 * A ring means unwatched stories (grey once seen). Tapping plays that
 * person's stories, then moves on to the next person, Instagram-style;
 * back from someone's first story returns to the previous person's last.
 * Hidden when nobody has a live story.
 */
export function StoriesRow({ groups, now }: { groups: StoryGroup[]; now: number }) {
  const [seen, setSeen] = useState<Record<string, string>>({});
  const [ready, setReady] = useState(false);
  /** the person order is frozen when the viewer opens, so "next person" stays stable while watching */
  const [open, setOpen] = useState<{ order: string[]; group: number; start: number } | null>(null);

  useEffect(() => {
    // read after mount: SSR must match the first paint
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSeen(readSeen());
    setReady(true);
  }, []);

  const firstUnseen = useCallback(
    (g: StoryGroup) => g.stories.findIndex((s) => !seen[g.actorUri] || s.published_at > seen[g.actorUri]),
    [seen],
  );

  const onSeen = useCallback((actorUri: string, s: StoryItem) => {
    setSeen((prev) => {
      if (prev[actorUri] && prev[actorUri] >= s.published_at) return prev;
      const next = { ...prev, [actorUri]: s.published_at };
      localStorage.setItem(SEEN_KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  if (groups.length === 0) return null;
  // people with unwatched stories first (stable sort keeps newest-first within each part)
  const ordered = ready ? [...groups].sort((a, b) => Number(firstUnseen(a) === -1) - Number(firstUnseen(b) === -1)) : groups;
  const byUri = new Map(groups.map((g) => [g.actorUri, g]));
  const current = open ? (byUri.get(open.order[open.group]) ?? null) : null;

  return (
    <nav aria-label="Stories" className="no-scrollbar -mx-1 -mt-1 flex shrink-0 gap-4 overflow-x-auto border-b px-1 pt-1 pb-4 max-lg:gap-3">
      {ordered.map((g, i) => {
        const unseen = !ready || firstUnseen(g) !== -1;
        return (
          <button
            key={g.actorUri}
            type="button"
            onClick={() => setOpen({ order: ordered.map((x) => x.actorUri), group: i, start: Math.max(0, firstUnseen(g)) })}
            className="flex w-[60px] shrink-0 flex-col items-center gap-[7px]"
            aria-label={`${g.name}: ${g.stories.length === 1 ? "1 story" : `${g.stories.length} stories`}${unseen ? " (new)" : ""}`}
          >
            <span className={`block transition-transform active:scale-95 ${unseen ? "story-ring" : "story-ring-seen"}`}>
              <span className="block">
                <ActorAvatar src={g.avatar} name={g.name} handle={g.handle} size={48} />
              </span>
            </span>
            <span className={`w-full truncate text-center text-[12.5px] ${unseen ? "text-ink-2" : "text-muted-foreground"}`}>
              {firstName(g.name)}
            </span>
          </button>
        );
      })}
      {current && open && (
        <StoryViewer
          key={current.actorUri}
          stories={current.stories}
          startAt={open.start}
          name={current.name}
          handle={current.handle}
          avatarSrc={current.avatar}
          now={now}
          openLink={false}
          onSeen={(s) => onSeen(current.actorUri, s)}
          onClose={() => setOpen(null)}
          onStart={() => {
            // back past their first story: the previous person's, from their last one
            const prev = open.group - 1;
            const prevGroup = byUri.get(open.order[prev] ?? "");
            if (prevGroup) setOpen({ ...open, group: prev, start: prevGroup.stories.length - 1 });
          }}
          onEnd={() => {
            const next = open.group + 1;
            const nextGroup = byUri.get(open.order[next] ?? "");
            setOpen(nextGroup ? { ...open, group: next, start: Math.max(0, firstUnseen(nextGroup)) } : null);
          }}
        />
      )}
    </nav>
  );
}

/** "Kevin Beaumont :verified:" → "Kevin": the row is first names, as drawn. */
function firstName(name: string): string {
  return name.replace(/:[\w-]+:/g, "").trim().split(/\s+/)[0] || name;
}
