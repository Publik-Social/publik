"use client";

import { useState } from "react";
import { PhotoCarousel } from "@/components/photo-carousel";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { requestClock, relative } from "@/lib/relative";
import { TAB_KINDS } from "@/lib/formats";

type StreamRow = {
  item: {
    id: string;
    object_uri: string | null;
    actor_uri: string;
    actor_name: string | null;
    actor_handle: string | null;
    kind: string | null;
    summary: string | null;
    content: string | null;
    media_json: string | null;
    in_reply_to: string | null;
    occurred_at: string | null;
    read_at: string | null;
  };
  depth: 0 | 1 | 2;
  unknownParent: boolean;
};

function Meta({ item, now }: { item: StreamRow["item"]; now: number }) {
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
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
  );
}

export function StreamCard({ item, now, admin = false }: { item: StreamRow; now: number; admin?: boolean }) {
  const media: { url: string; alt: string }[] = (() => {
    try {
      return item.item.media_json ? JSON.parse(item.item.media_json) : [];
    } catch {
      return [];
    }
  })();
  if (item.depth > 0) {
    // a reply in a thread — lighter, tucked under its parent
    return (
      <div
        className={`${item.depth === 1 ? "ml-8" : "ml-14"} border-l-2 border-dashed border-muted-foreground/40 pl-4`}
        aria-label={`Reply by ${item.item.actor_name ?? item.item.actor_handle ?? "someone"}`}
      >
        <Meta item={item.item} now={now} />
        {item.item.content && (
          <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-foreground/90">{item.item.content}</p>
        )}
        {media.length > 0 && (
          <div className="mt-2">
            <div className="grid gap-2">
              {media.slice(0, 2).map((m, i) => (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img key={i} src={m.url} alt={m.alt ?? ""} loading="lazy" className="max-h-48 w-auto border object-cover" />
              ))}
            </div>
          </div>
        )}
      </div>
    );
  }

  if (item.unknownParent) {
    // a reply to a post we haven't placed: top level, context stated
    return (
      <Card className="py-5">
        <CardContent className="flex flex-col gap-2 px-5">
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <span className="border px-1.5 py-0.5 text-[11px]">↳ reply to a post we haven&rsquo;t seen</span>
            <span className="font-medium text-foreground">{item.item.actor_name ?? item.item.actor_handle}</span>
            {item.item.actor_handle && <span className="select-all">{item.item.actor_handle}</span>}
            <span>·</span>
            <span>{item.item.occurred_at ? relative(item.item.occurred_at, now) : ""}</span>
          </div>
          {item.item.summary && <h3 className="font-semibold leading-snug">{item.item.summary}</h3>}
          {item.item.content && (
            <p className="whitespace-pre-line text-[15px] leading-relaxed text-foreground/90">{item.item.content}</p>
          )}
          {admin && item.item.object_uri && (
            <span className="text-[11px] text-muted-foreground/70 select-all">{item.item.object_uri}</span>
          )}
        </CardContent>
      </Card>
    );
  }

  // an original post
  return (
    <Card className="py-5">
      <CardContent className="flex flex-col gap-2 px-5">
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <span className="font-medium text-foreground">{item.item.actor_name ?? item.item.actor_handle}</span>
          {item.item.actor_handle && <span className="select-all">{item.item.actor_handle}</span>}
          <span>·</span>
          <span>{item.item.occurred_at ? relative(item.item.occurred_at, now) : ""}</span>
          {item.item.kind && (
            <Badge variant="outline" className="font-normal text-muted-foreground">
              {TAB_KINDS.find((k) => k.kind === item.item.kind)?.label ?? item.item.kind}
            </Badge>
          )}
        </div>
        {item.item.summary && <h3 className="font-semibold leading-snug">{item.item.summary}</h3>}
        {item.item.content && (
          <p className="whitespace-pre-line text-[15px] leading-relaxed text-foreground/90">{item.item.content}</p>
        )}
        {media.length > 0 && (
          <div className="mt-1">
            <div className={`grid gap-2 ${media.length > 1 ? "grid-cols-1" : "grid-cols-1"}`}>
              {media.slice(0, 4).map((m, i) => (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img key={i} src={m.url} alt={m.alt ?? ""} loading="lazy" className="border object-cover" />
              ))}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

/** The followed-people stream with its own local kind filter (no URL coupling). */
export function Stream({ rows, admin = false }: { rows: StreamRow[]; admin?: boolean }) {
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
            <StreamCard key={row.item.id} item={row} now={now} admin={admin} />
          ))}
        </div>
      )}
    </section>
  );
}
