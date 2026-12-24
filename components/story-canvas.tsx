"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { TONES, isMediaLook, parseListBody, storyKicker, type StoryStyle } from "@/lib/story-style";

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
  mediaGestures,
  guides = false,
}: {
  style: StoryStyle;
  body: string;
  publishedAt: string | null;
  author: string;
  media?: ReactNode;
  editable?: { onChange: (text: string) => void; placeholder: string; autoFocus?: boolean };
  /** leave room at the top for the viewer's header (progress, name, buttons) */
  topInset?: boolean;
  /** the editor: pointer handlers on the picture (drag and pinch to reframe) */
  mediaGestures?: React.HTMLAttributes<HTMLDivElement>;
  /** the editor: show the safe area */
  guides?: boolean;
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
    const look = style.look;
    const gestures = { ...mediaGestures, style: { touchAction: mediaGestures ? "none" : undefined } };
    // the safe area: where text never meets the progress bar, header or edges
    const guide = guides ? (
      <div className={`pointer-events-none absolute inset-x-[4.7cqw] bottom-[5cqw] rounded-[2cqw] border border-dashed border-white/55 ${topInset ? "top-[21cqw]" : "top-[6cqw]"}`} />
    ) : null;

    if (look === "frame") {
      // passe-partout: the picture inset on paper, the text below it
      return (
        <div className="size-full" style={{ containerType: "size" }}>
          <div className="relative flex size-full flex-col bg-[#FAF8F4] px-[4.7cqw] pb-[6.5cqw] text-[#0F1D36]" style={{ paddingTop: topInset ? "21cqw" : "5cqw" }}>
            <div className="relative h-[62%] shrink-0 overflow-hidden rounded-[3.3cqw] bg-black" {...gestures}>
              {media}
            </div>
            <div className="flex min-h-0 flex-1 flex-col px-[2cqw] pt-[4.5cqw]">
              <p className="font-mono text-[3.1cqw] font-medium tracking-[0.08em] text-[#2B55A3] uppercase">{kicker}</p>
              <FitText
                body={body}
                editable={editable}
                boxClass="mt-[2.4cqw] min-h-0 flex-1"
                textClass="font-serif font-[380] tracking-[-0.015em] [text-wrap:pretty]"
                min={0.05}
                max={0.1}
                leading={captionLeading}
              />
            </div>
          </div>
        </div>
      );
    }

    return (
      <div className="relative size-full overflow-hidden bg-black" style={{ containerType: "size" }}>
        <div className="absolute inset-0 overflow-hidden" {...gestures}>
          {media}
        </div>
        {guide}
        {look === "caption" && (
          <>
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[62%] bg-gradient-to-t from-[rgba(12,18,32,.8)] via-[rgba(12,18,32,.36)] via-45% to-transparent" />
            <div className="absolute inset-x-[7.3cqw] bottom-[8cqw] text-[#FAF8F4]">
              <p className="mb-[2.6cqw] font-mono text-[3.1cqw] font-medium tracking-[0.08em] uppercase opacity-80">{kicker}</p>
              <FitText
                body={body}
                editable={editable}
                align="end"
                boxClass="max-h-[44cqw]"
                textClass="font-serif font-normal tracking-[-0.01em] [text-wrap:pretty]"
                min={0.058}
                max={0.12}
                leading={captionLeading}
              />
            </div>
          </>
        )}
        {look === "cover" && (
          <>
            <div className="pointer-events-none absolute inset-x-0 top-0 h-[64%] bg-gradient-to-b from-[rgba(12,18,32,.72)] via-[rgba(12,18,32,.3)] via-50% to-transparent" />
            <div className={`absolute inset-x-[6.7cqw] text-white ${topInset ? "top-[24cqw]" : "top-[9cqw]"}`}>
              <p className="flex justify-between border-b border-white/60 pb-[2.4cqw] font-mono text-[3.1cqw] font-medium tracking-[0.08em] uppercase">
                <span>{kicker}</span>
                <span>{time}</span>
              </p>
              <FitText
                body={body}
                editable={editable}
                boxClass="mt-[4cqw] h-[56cqw]"
                textClass="font-serif font-[560] tracking-[-0.035em] [font-variation-settings:'opsz'_72] [text-wrap:balance] [text-shadow:0_1px_18px_rgba(0,0,0,.25)]"
                min={0.07}
                max={0.2}
                leading={coverLeading}
              />
            </div>
          </>
        )}
        {look === "slip" && (
          // a paper caption card laid on the picture, slightly askew: legible on any image
          <div className="absolute right-[15cqw] bottom-[8.7cqw] left-[6cqw] -rotate-[1.2deg] rounded-[1.3cqw] bg-[#FAF8F4] px-[5.3cqw] pt-[4.4cqw] pb-[4cqw] text-[#0F1D36] shadow-[0_3cqw_8cqw_-3cqw_rgba(0,0,0,.5)]">
            <p className="mb-[1.8cqw] font-mono text-[3.1cqw] font-medium tracking-[0.08em] text-[#2B55A3] uppercase">{kicker}</p>
            <FitText
              body={body}
              editable={editable}
              boxClass="max-h-[25cqw]"
              textClass="font-serif font-[420] [text-wrap:pretty]"
              min={0.045}
              max={0.08}
              leading={slipLeading}
            />
          </div>
        )}
      </div>
    );
  }

  const tone = TONES[style.tone ?? "paper"];
  return (
    // the outer box is the container; cqw inside resolve against it (never against the box itself)
    <div className="size-full" style={{ containerType: "size" }}>
    <div
      className={`relative flex size-full flex-col px-[8.7cqw] pb-[7cqw] ${top}`}
      style={{ background: tone.bg, color: tone.ink, ["--story-accent" as string]: tone.accent }}
    >
      <p className="border-b pb-[3cqw] font-mono text-[3.1cqw] font-medium tracking-[0.08em] uppercase" style={{ color: tone.accent, borderColor: tone.rule }}>
        {kicker}
      </p>
      {style.look === "drop" ? (
        // the essay's first paragraph: a blue initial over three lines. Plain text
        // while it's being written: a caret can't get in front of a floated initial
        <FitText
          body={body}
          editable={editable}
          boxClass="my-[5.5cqw] min-h-0 flex-1"
          textClass="font-serif font-normal [text-wrap:pretty] not-focus:first-letter:mr-[0.08em] not-focus:first-letter:font-medium not-focus:first-letter:text-(--story-accent) not-focus:first-letter:[-webkit-initial-letter:3] not-focus:first-letter:[initial-letter:3]"
          min={0.045}
          max={0.095}
          leading={dropLeading}
        />
      ) : style.look === "list" ? (
        // a title line, then numbered lines with the accent's old-style numerals
        <FitText
          body={body}
          editable={editable}
          boxClass="my-[5.5cqw] min-h-0 flex-1"
          textClass="font-serif font-normal"
          min={0.045}
          max={0.1}
          leading={listLeading}
          render={(text) => <ListBody text={text} rule={tone.rule} />}
        />
      ) : (
        <FitText
          body={body}
          editable={editable}
          boxClass="my-[5.5cqw] min-h-0 flex-1"
          textClass="font-serif font-[340] tracking-[-0.025em] [font-variation-settings:'opsz'_48] [text-wrap:pretty]"
          min={0.06}
          max={0.33}
          leading={paperLeading}
        />
      )}
      <p className="flex items-baseline justify-between border-t pt-[3cqw] text-[4cqw]" style={{ borderColor: tone.rule, color: tone.soft }}>
        <span className="font-sans">{author}</span>
        <span className="font-mono text-[3.1cqw] tracking-[0.08em] uppercase">{time}</span>
      </p>
    </div>
    </div>
  );
}

const captionLeading = (r: number) => (r > 0.09 ? 1.14 : 1.24);
const coverLeading = () => 0.96;
const dropLeading = () => 1.38;
const listLeading = () => 1.3;
const slipLeading = () => 1.22;
const paperLeading = (r: number) => (r > 0.12 ? 1.07 : r > 0.08 ? 1.18 : 1.3);

function ListBody({ text, rule }: { text: string; rule: string }) {
  const { title, items } = parseListBody(text);
  return (
    <div className="whitespace-normal">
      {title && (
        <p className="border-b pb-[0.45em] text-[1.45em] leading-[1.08] tracking-[-0.02em]" style={{ borderColor: rule }}>
          {title}
        </p>
      )}
      <ol>
        {items.map((item, i) => (
          <li key={i} className="grid grid-cols-[1.6em_1fr] border-b py-[0.55em]" style={{ borderColor: `color-mix(in srgb, ${rule} 30%, transparent)` }}>
            <span className="text-[1.3em] leading-none text-(--story-accent) [font-variant-numeric:oldstyle-nums]">{i + 1}</span>
            <span>{item}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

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
  render,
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
  /** draw the text some other way when it isn't being edited (List) */
  render?: (text: string) => ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  const text = useRef<HTMLDivElement>(null);
  // a look drawn another way (List) shows that drawing until you tap to write
  const [writing, setWriting] = useState(false);
  const preview = !!(editable && render && !writing);

  const fit = useCallback(() => {
    const b = box.current;
    const t = text.current;
    if (!b || !t || b.clientWidth === 0) return;
    const W = b.clientWidth;
    const apply = (r: number) => {
      t.style.fontSize = `${r * W}px`;
      t.style.lineHeight = String(leading(r));
    };
    // a box with a max-height hugs its text (caption, slip); others have a fixed height
    const maxH = parseFloat(getComputedStyle(b).maxHeight);
    const limit = Number.isFinite(maxH) ? maxH : b.clientHeight;
    const fits = () => t.offsetHeight <= limit + 1 && t.scrollWidth <= t.clientWidth + 1;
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
    if (text.current && editable && !preview && document.activeElement !== text.current && text.current.innerText.replace(/\n$/, "") !== body) text.current.textContent = body;
    fit();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editable && !preview ? null : body, fit, preview]);

  useEffect(() => {
    if (editable && render && writing) text.current?.focus();
  }, [editable, render, writing]);

  useEffect(() => {
    const b = box.current;
    if (!b) return;
    const ro = new ResizeObserver(() => fit());
    ro.observe(b);
    document.fonts?.ready.then(() => fit());
    if (editable?.autoFocus && !render) text.current?.focus();
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fit]);

  return (
    <div ref={box} className={`flex overflow-hidden ${align === "end" ? "items-end" : "items-start"} ${boxClass}`}>
      <div
        key={preview ? "preview" : "text"}
        ref={text}
        className={`w-full whitespace-pre-wrap outline-none ${textClass} ${editable ? "cursor-text empty:before:opacity-45 empty:before:content-[attr(data-placeholder)]" : ""}`}
        {...(preview
          ? {
              role: "button",
              tabIndex: 0,
              "aria-label": "Story text",
              onClick: () => setWriting(true),
              onFocus: () => setWriting(true),
              // empty: the placeholder drawn as a list, faint, so the shape shows
              children: <div className={body ? "" : "opacity-45"}>{render!(body || editable!.placeholder)}</div>,
            }
          : editable
          ? {
              // Drop cap draws its initial only when unfocused, so the size changes with focus
              onFocus: () => fit(),
              onBlur: () => {
                setWriting(false);
                fit();
              },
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
          : { children: render ? render(body) : body })}
      />
    </div>
  );
}
