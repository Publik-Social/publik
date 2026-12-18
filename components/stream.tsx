"use client";

import { useState } from "react";
import Link from "next/link";
import { PhotoCarousel } from "@/components/photo-carousel";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import type { FollowingItem } from "@/lib/social";
import type { Kind } from "@/lib/formats";
import { TAB_KINDS } from "@/lib/formats";
import { relative } from "@/lib/relative";

/** A post from a followed person, as stored when it arrived. */
export function StreamCard({
  item,
  now,
}: {
  item: Omit<FollowingItem, "is_mention"> & { is_mention: number };
  now: number;
}) {
  const media: { url: string; alt: string }[] = (() => {
    try {
      return item.media_json ? JSON.parse(item.media_json) : [];
    } catch {
      return [];
    }
  })();

  return (
    <Card className={`py-5 ${item.read_at == null ? "border-foreground/30" : "opacity-90"}`}>
      <CardContent className="flex flex-col gap-2 px-5">
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <span className="font-medium text-foreground">{item.actor_name ?? item.actor_handle}</span>
          {item.actor_handle && <span className="select-all">{item.actor_handle}</span>}
          <span>·</span>
          <span>{item.occurred_at ? relative(item.occurred_at, now) : ""}</span>
          {item.kind && (
            <Badge variant="outline" className="font-normal text-muted-foreground">
              {TAB_KINDS.find((k) => k.kind === item.kind)?.label ?? item.kind}
            </Badge>
          )}
        </div>
        {item.summary && <h3 className="font-semibold leading-snug">{item.summary}</h3>}
        {item.content && <p className="whitespace-pre-line text-[15px] leading-relaxed text-foreground/90">{item.content}</p>}
        {media.length > 0 &&
          (media.length === 1 ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img src={media[0].url} alt={media[0].alt ?? ""} loading="lazy" className="aspect-[4/5] w-full border object-cover" />
          ) : (
            <PhotoCarousel postId={item.object_uri ?? item.id} media={media.map((m) => ({ path: m.url, alt_text: m.alt }))} />
          ))}
        {item.object_uri && (
          <a href={item.object_uri} className="w-fit text-xs text-muted-foreground underline-offset-2 hover:underline">
            original ↗
          </a>
        )}
      </CardContent>
    </Card>
  );
}

/** The followed-people stream with its own local kind filter (no URL coupling). */
export function Stream({ items, now }: { items: FollowingItem[]; now: number }) {
  const [filter, setFilter] = useState<string>("all");
  const visible = items.filter((i) => filter === "all" || i.kind === filter);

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
        <div className="flex flex-col gap-4">
          {visible.map((item) => (
            <StreamCard key={item.id} item={item} now={now} />
          ))}
        </div>
      )}
    </section>
  );
}

/** Link so the split header can jump back to the stream. */
export function StreamLink() {
  return (
    <Link href="/following" className="text-sm underline-offset-4 hover:underline">
      open stream ↗
    </Link>
  );
}
