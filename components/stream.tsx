"use client";

import { useState } from "react";
import { PhotoCarousel } from "@/components/photo-carousel";
import { FollowButton } from "@/components/follow-button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import type { StreamRow } from "@/lib/social";
import { requestClock, relative } from "@/lib/relative";
import { TAB_KINDS } from "@/lib/formats";

type DirectRow = StreamRow["item"];

function Media({ media, max = 4 }: { media: { url: string; alt: string }[]; max?: number }) {
  if (media.length === 0) return null;
  return (
    <div className="mt-2 grid gap-2">
      {media.slice(0, max).map((m, i) => (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img key={i} src={m.url} alt={m.alt ?? ""} loading="lazy" className="max-h-72 w-auto border object-cover" />
      ))}
    </div>
  );
}

/**
 * Actor line: name, handle, time, kind — with the follow button directly
 * next to the handle when the person isn't followed yet (Anna, 2026-12-19:
 * threads are the natural place to find people).
 */
function Meta({
  item,
  now,
  showFollow,
}: {
  item: DirectRow;
  now: number;
  showFollow?: string | null;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
      <span className="font-medium text-foreground">{item.actor_name ?? item.actor_handle}</span>
      {item.actor_handle && <span className="select-all">{item.actor_handle}</span>}
      {showFollow != null && <FollowButton handle={showFollow} />}
      <span>·</span>
      <span>{item.occurred_at ? relative(item.occurred_at, now) : ""}</span>
      {item.kind && (
        <Badge variant="outline" className="font-normal text-muted-foreground">
          {TAB_KINDS.find((k) => k.kind === item.kind)?.label ?? item.kind}
        </Badge>
      )}
    </div>
  );
}

function followTarget(item: DirectRow, notFollowed: string[]): string | null {
  return notFollowed.includes(item.actor_uri) ? (item.actor_handle ?? item.actor_uri) : null;
}

export function StreamCard({
  row,
  now,
  admin = false,
  notFollowed = [],
}: {
  row: StreamRow;
  now: number;
  admin?: boolean;
  notFollowed?: string[];
}) {
  const item = row.item;
  const media: { url: string; alt: string }[] = (() => {
    try {
      return item.media_json ? JSON.parse(item.media_json) : [];
    } catch {
      return [];
    }
  })();
  const showFollow = followTarget(item, notFollowed);
  const isBoost = item.activity_type === "Announce";

  if (row.depth > 0) {
    // a reply in a thread — lighter, tucked under its parent
    return (
      <div
        className={`${row.depth === 1 ? "ml-8" : "ml-14"} border-l-2 border-dashed border-muted-foreground/40 pl-4`}
        aria-label={`Reply by ${item.actor_name ?? item.actor_handle ?? "someone"}`}
      >
        <Meta item={item} now={now} showFollow={showFollow} />
        {item.content && (
          <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-foreground/90">{item.content}</p>
        )}
        {item.kind === "photo" && <Media media={media} max={2} />}
      </div>
    );
  }

  if (row.unknownParent || row.replyingToMine) {
    // a reply stood on its own: state the context instead of faking it
    return (
      <Card className="py-5">
        <CardContent className="flex flex-col gap-2 px-5">
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            {row.replyingToMine ? (
              <span className="border px-1.5 py-0.5 text-[11px]">↳ reply to your post</span>
            ) : (
              <span className="border px-1.5 py-0.5 text-[11px]">↳ reply to a post we haven&rsquo;t seen</span>
            )}
          </div>
          <Meta item={item} now={now} showFollow={showFollow} />
          {item.summary && <h3 className="font-semibold leading-snug">{item.summary}</h3>}
          {item.content && (
            <p className="whitespace-pre-line text-[15px] leading-relaxed text-foreground/90">{item.content}</p>
          )}
          <Media media={media} />
          {admin && item.object_uri && (
            <span className="text-[11px] text-muted-foreground/70 select-all">{item.object_uri}</span>
          )}
        </CardContent>
      </Card>
    );
  }

  // an original: her people's own thoughts, links, photos and clips
  return (
    <Card className="py-5">
      <CardContent className="flex flex-col gap-2 px-5">
        <Meta item={item} now={now} showFollow={showFollow} />
        {isBoost && item.object_uri && (
          <a href={item.object_uri} className="w-fit text-xs text-muted-foreground underline-offset-2 hover:underline">
            view the boosted post ↗
          </a>
        )}
        {item.summary && <h3 className="font-semibold leading-snug">{item.summary}</h3>}
        {item.content && (
          <p className="whitespace-pre-line text-[15px] leading-relaxed text-foreground/90">{item.content}</p>
        )}
        {item.kind === "video" ? (
          <div className="relative aspect-video w-full overflow-hidden border bg-muted">
            {media[0] && (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img src={media[0].url} alt={media[0].alt ?? ""} loading="lazy" className="h-full w-full object-cover" />
            )}
            <span className="absolute top-1 right-1 border bg-background/80 px-1 text-[10px] leading-4">▶</span>
          </div>
        ) : item.kind === "photo" && media.length > 0 ? (
          <PhotoCarousel
            postId={String(item.object_uri ?? item.id)}
            media={media.map((m) => ({ path: m.url, alt_text: m.alt }))}
          />
        ) : (
          media.length > 0 && <Media media={media} />
        )}
      </CardContent>
    </Card>
  );
}

/** The followed-people stream with its own local kind filter (no URL coupling). */
export function Stream({
  rows,
  admin = false,
  notFollowed = [],
}: {
  rows: StreamRow[];
  admin?: boolean;
  notFollowed?: string[];
}) {
  const now = requestClock();
  const [filter, setFilter] = useState<string>("all");
  const visible = rows.filter((r) => filter === "all" || r.item.kind === filter);

  return (
    <section className="flex flex-col gap-4" aria-label="People you follow">
      <div className="flex flex-wrap items-center gap-1">
        {[{ kind: "all", label: "All" }, ...TAB_KINDS].map(({ kind: k, label }) => (
          <button
            key={k}
            type="button"
            onClick={() => setFilter(k)}
            className={`h-7 border px-3 text-xs ${filter === k ? "border-foreground bg-foreground text-background" : "text-muted-foreground hover:bg-accent"}`}
          >
            {label}
          </button>
        ))}
      </div>
      {visible.length === 0 ? (
        <p className="py-14 text-center text-sm text-muted-foreground">
          Nothing from the people you follow yet.
        </p>
      ) : (
        <div className="flex flex-col gap-3">
          {visible.map((row) => (
            <StreamCard key={row.item.id} row={row} now={now} admin={admin} notFollowed={notFollowed} />
          ))}
        </div>
      )}
    </section>
  );
}
