"use client";

import { X } from "lucide-react";
import { cardHost, type LinkCard } from "@/lib/link-card";

/**
 * What a link in a post leads to, under the writer's own words: picture on
 * top, whose site it is, the title, a line of it. The whole card opens the
 * page. In the post box it isn't a link; `onRemove` takes it away.
 */
export function LinkCardView({ card, onRemove, preview = false, className = "" }: { card: LinkCard; onRemove?: () => void; preview?: boolean; className?: string }) {
  const inside = (
    <>
      {card.image && (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img src={card.image} alt="" loading="lazy" onError={(e) => (e.currentTarget.style.display = "none")} className="aspect-[2/1] w-full bg-muted object-cover" />
      )}
      <span className="block px-4 pt-3 pb-3.5">
        <span className="block truncate font-mono text-[11px] font-medium tracking-[0.06em] text-highlight uppercase">{cardHost(card.url)}</span>
        <span className="mt-2 line-clamp-3 font-serif text-[21px] leading-[1.15] tracking-[-0.015em] text-foreground group-hover:underline group-hover:decoration-1 group-hover:underline-offset-4">{card.title}</span>
        {card.text && <span className="mt-1.5 line-clamp-2 font-serif text-[14.5px] leading-[1.45] text-muted-foreground italic">{card.text}</span>}
      </span>
    </>
  );
  const shell = `${preview ? "" : "group "}relative block overflow-hidden rounded-(--r-media) border bg-card ${className}`;
  if (!preview) {
    return (
      <a href={card.url} target="_blank" rel="nofollow noopener noreferrer" className={shell}>
        {inside}
      </a>
    );
  }
  return (
    <div className={shell}>
      {inside}
      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          aria-label="Take the link away"
          title="Take the link away"
          className="absolute top-2.5 right-2.5 flex size-9 items-center justify-center rounded-full border bg-card text-foreground hover:bg-muted"
        >
          <X className="size-4" />
        </button>
      )}
    </div>
  );
}
