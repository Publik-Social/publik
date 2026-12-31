"use client";

import { X } from "lucide-react";
import { ActorAvatar } from "@/components/actor-avatar";
import { LinkCardView } from "@/components/link-card";
import type { LinkCard } from "@/lib/link-card";
import { quotedName, type OwnQuote, type QuoteCard } from "@/lib/quote-card";

const domainOf = (handle: string | null) => handle?.split("@").filter(Boolean).pop() ?? null;

/** Someone's post under someone else's words: who, their words, their picture. The whole card opens it. */
export function QuoteCardView({ card, onRemove, preview = false, className = "" }: { card: QuoteCard; onRemove?: () => void; preview?: boolean; className?: string }) {
  const name = quotedName(card.author);
  const inside = (
    <>
      <span className="flex items-center gap-2.5 px-4 pt-3">
        <ActorAvatar src={card.author.avatar} name={card.author.name} handle={card.author.handle} size={28} />
        <span className={`flex min-w-0 items-baseline gap-2 ${onRemove ? "pr-11" : ""}`}>
          <span className="truncate text-[14px] font-semibold">{name}</span>
          <span className="truncate text-[13.5px] text-muted-foreground">{domainOf(card.author.handle)}</span>
        </span>
      </span>
      <span className="block px-4 pt-2 pb-3.5">
        {card.title && <span className="line-clamp-3 font-serif text-[21px] leading-[1.15] tracking-[-0.015em]">{card.title}</span>}
        {card.text && (
          <span className={card.title ? "mt-1 line-clamp-3 font-serif text-[14.5px] leading-[1.45] text-muted-foreground italic" : "line-clamp-6 font-serif text-[16.5px] leading-[1.42] break-words whitespace-pre-line text-pretty"}>{card.text}</span>
        )}
      </span>
      {card.image && (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img src={card.image.url} alt={card.image.alt ?? ""} loading="lazy" onError={(e) => (e.currentTarget.style.display = "none")} className="max-h-[420px] w-full bg-muted object-cover" />
      )}
    </>
  );
  const shell = `relative block overflow-hidden rounded-(--r-media) border bg-card text-foreground ${className}`;
  if (!preview) {
    return (
      <a href={card.url} target="_blank" rel="nofollow noopener noreferrer" aria-label={`${name}’s post`} className={`${shell} transition-colors hover:border-input`}>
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
          aria-label="Take the post away"
          title="Take the post away"
          className="absolute top-2 right-2 flex size-9 items-center justify-center rounded-full border bg-card text-foreground hover:bg-muted"
        >
          <X className="size-4" />
        </button>
      )}
    </div>
  );
}

/** Under her own post: theirs, or a link to it while it may not be shown. Only she is told that an answer is awaited. */
export function OwnQuoteView({ quote, link, admin, className = "" }: { quote: OwnQuote; link: LinkCard | null; admin: boolean; className?: string }) {
  if (quote.card) return <QuoteCardView card={quote.card} className={className} />;
  return (
    <div className={className}>
      {link ? (
        <LinkCardView card={link} />
      ) : (
        <a href={quote.url} target="_blank" rel="nofollow noopener noreferrer" className="break-all text-[14.5px] text-highlight hover:underline">
          {quote.url.replace(/^https?:\/\//, "")}
        </a>
      )}
      {admin && quote.waitingFor && <p className="mt-1.5 text-[13.5px] text-muted-foreground">Waiting for {quote.waitingFor} to say yes to being quoted. Until then your post has a link.</p>}
    </div>
  );
}
