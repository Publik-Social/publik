"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { TONES, isMediaLook, storyKicker, type StoryStyle } from "@/lib/story-style";

/**
 * One story, drawn the way it looks (new-post workshop, 2026-12-20).
 * The editor and the viewer both render this, so what she makes is what
 * people see. It fills its parent; every size inside is in container
 * units (cqw), so it's the same picture full screen, in the editor or as
 * a thumbnail. The text sizes itself: the largest size that still fits
 * its box, so a word becomes a poster and a paragraph stays readable.
 *
 * `media` is the picture or clip for photo/video stories, rendered by the
 * caller (the viewer owns playback); style it with mediaStyle() from
 * lib/story-style.
 * `editable` makes the text itself the input (plain text, no formatting).
 */
export function StoryCanvas({
  style,
  body,
  publishedAt,
  author,
  media,
  editable,
  topInset = true,
}: {
  style: StoryStyle;
  body: string;
  publishedAt: string | null;
  author: string;
  media?: ReactNode;
  editable?: { onChange: (text: string) => void; placeholder: string; autoFocus?: boolean };
  /** leave room at the top for the viewer's header (progress, name, buttons) */
  topInset?: boolean;
}) {
  // dates in the reader's own time zone: only after mount, since the server's zone isn't theirs
  const [mounted, setMounted] = useState(false);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setMounted(true), []);
  const when = mounted ? publishedAt : null;
  const kicker = when ? storyKicker(when) : "Story";
  const time = when ? new Date(when).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }) : "";
  const top = topInset ? "pt-[24cqw]" : "pt-[10cqw]";

  if (isMediaLook(style.look)) {
    return (
      <div className="relative size-full overflow-hidden bg-black" style={{ containerType: "size" }}>
        <div className="absolute inset-0">{media}</div>
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[62%] bg-gradient-to-t from-[rgba(12,18,32,.8)] via-[rgba(12,18,32,.36)] via-45% to-transparent" />
        <div className="absolute inset-x-[7.3cqw] bottom-[8cqw] text-[#FAF8F4]">
          <p className="mb-[2.6cqw] font-mono text-[3.1cqw] font-medium tracking-[0.08em] uppercase opacity-80">{kicker}</p>
          <FitText
            body={body}
            editable={editable}
            align="end"
            boxClass="h-[44cqw]"
            textClass="font-serif font-normal tracking-[-0.01em] [text-wrap:pretty]"
            min={0.058}
            max={0.12}
            leading={captionLeading}
          />
        </div>
      </div>
    );
  }

  const tone = TONES[style.tone ?? "paper"];
  return (
    // the outer box is the container; cqw inside resolve against it (never against the box itself)
    <div className="size-full" style={{ containerType: "size" }}>
    <div className={`relative flex size-full flex-col px-[8.7cqw] pb-[7cqw] ${top}`} style={{ background: tone.bg, color: tone.ink }}>
      <p className="border-b pb-[3cqw] font-mono text-[3.1cqw] font-medium tracking-[0.08em] uppercase" style={{ color: tone.accent, borderColor: tone.rule }}>
        {kicker}
      </p>
      <FitText
        body={body}
        editable={editable}
        boxClass="my-[5.5cqw] min-h-0 flex-1"
        textClass="font-serif font-[340] tracking-[-0.025em] [font-variation-settings:'opsz'_48] [text-wrap:pretty]"
        min={0.06}
        max={0.33}
        leading={paperLeading}
      />
      <p className="flex items-baseline justify-between border-t pt-[3cqw] text-[4cqw]" style={{ borderColor: tone.rule, color: tone.soft }}>
        <span className="font-sans">{author}</span>
        <span className="font-mono text-[3.1cqw] tracking-[0.08em] uppercase">{time}</span>
      </p>
    </div>
    </div>
  );
}

const captionLeading = (r: number) => (r > 0.09 ? 1.14 : 1.24);
const paperLeading = (r: number) => (r > 0.12 ? 1.07 : r > 0.08 ? 1.18 : 1.3);

/**
 * Text that fills its box: binary search on font size (as a share of the
 * box's width, between min and max) for the largest size whose text still
 * fits. Re-fits when the text, the box or the fonts change.
 */
function FitText({
  body,
  editable,
  boxClass,
  textClass,
  min,
  max,
  leading,
  align = "start",
}: {
  body: string;
  editable?: { onChange: (text: string) => void; placeholder: string; autoFocus?: boolean };
  boxClass: string;
  textClass: string;
  /** font size limits as a share of the box width */
  min: number;
  max: number;
  /** line height for a size (as a share of the width): tighter when large */
  leading: (ratio: number) => number;
  align?: "start" | "end";
}) {
  const box = useRef<HTMLDivElement>(null);
  const text = useRef<HTMLDivElement>(null);

  const fit = useCallback(() => {
    const b = box.current;
    const t = text.current;
    if (!b || !t || b.clientWidth === 0) return;
    const W = b.clientWidth;
    const apply = (r: number) => {
      t.style.fontSize = `${r * W}px`;
      t.style.lineHeight = String(leading(r));
    };
    const fits = () => t.offsetHeight <= b.clientHeight + 1 && t.scrollWidth <= t.clientWidth + 1;
    // words never break while sizing: a long word makes the text smaller instead
    t.style.overflowWrap = "normal";
    let lo = min;
    let hi = max;
    apply(hi);
    if (fits()) return;
    for (let i = 0; i < 14; i++) {
      const mid = (lo + hi) / 2;
      apply(mid);
      if (fits()) lo = mid;
      else hi = mid;
    }
    apply(lo);
    // at the smallest size, a word wider than the box may break
    if (!fits()) t.style.overflowWrap = "anywhere";
  }, [min, max, leading]);

  // the editable text is set once and then owned by the browser (no caret jumps)
  useLayoutEffect(() => {
    if (text.current && editable && document.activeElement !== text.current && text.current.innerText.replace(/\n$/, "") !== body) text.current.textContent = body;
    fit();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editable ? null : body, fit]);

  useEffect(() => {
    const b = box.current;
    if (!b) return;
    const ro = new ResizeObserver(() => fit());
    ro.observe(b);
    document.fonts?.ready.then(() => fit());
    if (editable?.autoFocus) text.current?.focus();
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fit]);

  return (
    <div ref={box} className={`flex overflow-hidden ${align === "end" ? "items-end" : "items-start"} ${boxClass}`}>
      <div
        ref={text}
        className={`w-full whitespace-pre-wrap outline-none ${textClass} ${editable ? "cursor-text empty:before:opacity-45 empty:before:content-[attr(data-placeholder)]" : ""}`}
        {...(editable
          ? {
              contentEditable: "plaintext-only" as unknown as boolean,
              suppressContentEditableWarning: true,
              role: "textbox",
              "aria-multiline": true,
              "aria-label": "Story text",
              "data-placeholder": editable.placeholder,
              onInput: (e: React.FormEvent<HTMLDivElement>) => {
                const v = e.currentTarget.innerText.replace(/\n$/, "");
                // an emptied box keeps a <br>; clear it so the placeholder shows
                if (v === "") e.currentTarget.textContent = "";
                editable.onChange(v);
                fit();
              },
            }
          : { children: body })}
      />
    </div>
  );
}
