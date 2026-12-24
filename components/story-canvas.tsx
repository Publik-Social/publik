"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from "react";
import { PAGE_HEIGHT, PEN_COLOURS, STORY_FONTS, hasTone, joinWords, parseListBody, penPath, readWords, splitWords, storyColours, storyPrompts, type StoryStyle } from "@/lib/story-style";

/**
 * One story, drawn the way it looks (new-post workshop, 2026-12-20; one
 * set of rules for every look, 2026-12-24). The editor and the viewer both
 * render this, so what you make is what people see. It fills its parent;
 * every size inside is in container units (cqw), so it's the same picture
 * full screen, in the editor or as a thumbnail.
 *
 * The rules every look shares: Newsreader at normal weight, the same margin,
 * and one small line at the foot for a place and a time. The words size
 * themselves: the largest size that still fits their box.
 *
 * `media` is the picture or clip for photo/video stories, rendered by the
 * caller (the viewer owns playback); style it with mediaStyle() from
 * lib/story-style.
 * `edit` makes every text a place to write (plain text, no formatting), with
 * a faint prompt while it's empty. `ghost` shows the prompts without the
 * writing, for the small pictures of the looks. Without either, a text
 * that was left empty isn't there at all.
 */
export type StoryEdit = {
  onBody: (text: string) => void;
  /** Side by side: the other half, a title line and then its lines */
  onSecond: (text: string) => void;
  onStep: (text: string) => void;
  onPlace: (text: string) => void;
  onTime: (text: string) => void;
};

export function StoryCanvas({
  style,
  body,
  second = "",
  media,
  media2,
  edit,
  ghost = false,
  topInset = true,
  mediaGestures,
  mediaGestures2,
  cornerButton = false,
  smallLine: withLine = true,
}: {
  style: StoryStyle;
  /** as stored; while editing (edit, ghost) as typed, with Side by side's other half in `second` */
  body: string;
  second?: string;
  media?: ReactNode;
  /** Two photos: the second one */
  media2?: ReactNode;
  edit?: StoryEdit;
  ghost?: boolean;
  /** leave room at the top for the viewer's header (progress, name, buttons) */
  topInset?: boolean;
  /** the editor: pointer handlers on the picture (drag and pinch to reframe) */
  mediaGestures?: React.HTMLAttributes<HTMLDivElement>;
  mediaGestures2?: React.HTMLAttributes<HTMLDivElement>;
  /** the viewer has a button in the bottom right corner: keep the time clear of it */
  cornerButton?: boolean;
  /** while editing (edit, ghost): whether the empty place and time show, waiting to be filled in */
  smallLine?: boolean;
}) {
  const { look, place = "", time = "", step = "" } = style;
  const prompts = storyPrompts(look);
  const open = Boolean(edit || ghost);
  const has = { body: open || body.trim() !== "", line: (open && withLine) || place !== "" || time !== "" };
  const words = { body, edit: edit?.onBody, ghost, prompt: prompts.title };

  // the looks with several texts
  const other = splitWords(second);
  const w = open ? { ...splitWords(body), title2: other.title, text2: other.text } : readWords(style, body);
  const part = {
    title: { body: w.title, edit: edit && ((t: string) => edit.onBody(joinWords(t, w.text))), ghost, prompt: prompts.title, label: "Title", single: true },
    text: { body: w.text, edit: edit && ((t: string) => edit.onBody(joinWords(w.title, t))), ghost, prompt: prompts.text, label: "Text" },
    title2: { body: w.title2, edit: edit && ((t: string) => edit.onSecond(joinWords(t, w.text2))), ghost, prompt: prompts.title2, label: "Second title", single: true },
    text2: { body: w.text2, edit: edit && ((t: string) => edit.onSecond(joinWords(w.title2, t))), ghost, prompt: prompts.text2, label: "Second text" },
  };
  const shown = (k: keyof typeof part) => open || part[k].body.trim() !== "";

  // the root of every look: the container for cqw, and the writer's font
  const family = STORY_FONTS.find((f) => f.font && f.font === style.font)?.family;
  const root = {
    ...(family ? { "data-story-font": "" } : {}),
    style: { containerType: "size", ...(family ? { "--story-font": family } : {}) } as CSSProperties,
  };

  // drawn by hand, over everything; the page has to be 9:16 for it to sit right (the viewer sees to that)
  const pen = style.pen?.length ? (
    <svg aria-hidden viewBox={`0 0 1000 ${PAGE_HEIGHT}`} preserveAspectRatio="none" className="pointer-events-none absolute inset-0 z-[5] size-full">
      {style.pen.map((l, i) => (
        <path key={i} d={penPath(l.p)} fill="none" stroke={PEN_COLOURS[l.c].hex} strokeWidth={11} strokeLinecap="round" strokeLinejoin="round" />
      ))}
    </svg>
  ) : null;

  const smallLine = "flex shrink-0 items-baseline gap-[4cqw] font-serif text-[5cqw] leading-[1.1]";
  const placeText = <SmallText value={place} prompt={prompts.place} label="Place" onChange={edit?.onPlace} ghost={ghost} />;
  const line = has.line ? (
    <div className={`${smallLine} justify-between ${cornerButton ? "pr-[44px]" : ""}`}>
      {placeText}
      <SmallText value={time} prompt={prompts.time} label="Time" onChange={edit?.onTime} ghost={ghost} />
    </div>
  ) : null;

  if (!hasTone(look)) {
    const gestures = { ...mediaGestures, style: { touchAction: mediaGestures ? "none" : undefined } };
    return (
      <div className="relative size-full overflow-hidden bg-black" {...root}>
        <div className="absolute inset-0 overflow-hidden" {...gestures}>
          {media}
        </div>
        {pen}
        {look === "plain" && has.line && (
          <>
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[28%] bg-gradient-to-t from-[rgba(12,18,32,.55)] to-transparent" />
            <div className="absolute inset-x-[8cqw] bottom-[8cqw] text-white">{line}</div>
          </>
        )}
        {look === "title" && (
          <>
            {(shown("title") || shown("text") || place) && <div className="pointer-events-none absolute inset-0 bg-[rgba(12,18,32,.42)]" />}
            <div
              className={`pointer-events-none absolute inset-x-[8cqw] bottom-[22cqw] flex flex-col gap-[3cqw] text-center text-white *:pointer-events-auto ${topInset ? "top-[25cqw]" : "top-[10cqw]"} ${style.at === "top" ? "justify-start" : style.at === "bottom" ? "justify-end" : "justify-center"}`}
            >
              {shown("title") && <FitText {...part.title} boxClass="max-h-[52cqw] shrink-0" textClass="[text-wrap:balance]" min={0.07} max={0.2} leading={titleLeading} />}
              {shown("text") && <FitText {...part.text} boxClass="max-h-[24cqw] shrink-0" textClass="[text-wrap:balance]" min={0.048} max={0.067} leading={smallLeading} />}
            </div>
            {((open && withLine) || place) && <div className={`${smallLine} absolute inset-x-[8cqw] bottom-[8cqw] justify-center text-center text-white`}>{placeText}</div>}
          </>
        )}
        {look === "caption" && (
          <>
            {(has.body || has.line) && (
              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[62%] bg-gradient-to-t from-[rgba(12,18,32,.8)] via-[rgba(12,18,32,.36)] via-45% to-transparent" />
            )}
            <div className="pointer-events-none absolute inset-x-[8cqw] bottom-[8cqw] flex flex-col gap-[5cqw] text-[#FAF8F4] *:pointer-events-auto">
              {has.body && (
                <FitText {...words} align="end" boxClass="max-h-[50cqw]" textClass="[text-wrap:pretty]" min={0.055} max={0.107} leading={smallLeading} />
              )}
              {line}
            </div>
          </>
        )}
        {look === "cover" && (
          <>
            {has.body && (
              <div className="pointer-events-none absolute inset-x-0 top-0 h-[64%] bg-gradient-to-b from-[rgba(12,18,32,.72)] via-[rgba(12,18,32,.3)] via-50% to-transparent" />
            )}
            {has.line && <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[24%] bg-gradient-to-t from-[rgba(12,18,32,.5)] to-transparent" />}
            <div className={`pointer-events-none absolute inset-x-[8cqw] text-white *:pointer-events-auto ${topInset ? "top-[25cqw]" : "top-[10cqw]"}`}>
              {has.body && (
                <FitText {...words} boxClass="max-h-[70cqw]" textClass="[text-wrap:pretty]" min={0.07} max={0.226} leading={titleLeading} />
              )}
            </div>
            <div className="absolute inset-x-[8cqw] bottom-[8cqw] text-white">{line}</div>
          </>
        )}
        {look === "slip" && (has.body || has.line) && (
          // a paper note laid on the picture: legible on any image
          <div className="absolute inset-x-[8cqw] bottom-[8cqw] flex flex-col gap-[4cqw] rounded-[3.6cqw] bg-[#FAF8F4] p-[5cqw] text-[#0F1D36]">
            {has.body && <FitText {...words} boxClass="max-h-[27cqw]" textClass="[text-wrap:pretty]" min={0.055} max={0.1} leading={smallLeading} />}
            {line}
          </div>
        )}
      </div>
    );
  }

  const tone = storyColours(style);
  // a picture with ground around it
  const inset = (content: ReactNode, gestures: React.HTMLAttributes<HTMLDivElement> | undefined, className: string) => (
    <div className={`relative overflow-hidden rounded-[3.6cqw] bg-black/15 ${className}`} {...gestures} style={{ touchAction: gestures ? "none" : undefined }}>
      {content}
    </div>
  );

  if (look === "versus") {
    const side = "flex min-h-0 flex-1 flex-col gap-[2.5cqw] px-[8cqw] pb-[8cqw]";
    const head = { boxClass: "max-h-[12cqw] shrink-0", textClass: "", min: 0.045, max: 0.06, leading: smallLeading };
    const rows = { boxClass: "min-h-0 flex-1", textClass: "", min: 0.055, max: 0.149, leading: smallLeading };
    const first = shown("title") || shown("text");
    return (
      <div className="relative size-full" {...root}>
        {pen}
        <div className="flex size-full flex-col" style={{ background: tone.bg, color: tone.ink }}>
          {first && (
            <div className={`${side} ${topInset ? "pt-[25cqw]" : "pt-[10cqw]"}`}>
              {shown("title") && <FitText {...part.title} {...head} />}
              {shown("text") && <FitText {...part.text} {...rows} />}
            </div>
          )}
          {(shown("title2") || shown("text2")) && (
            // alone, it takes the whole page in the page's own colours
            <div
              className={`${side} ${first ? "pt-[8cqw]" : topInset ? "pt-[25cqw]" : "pt-[10cqw]"}`}
              style={first ? { background: !style.ground && (style.tone ?? "paper") === "paper" ? tone.accent : tone.ink, color: tone.bg } : undefined}
            >
              {shown("title2") && <FitText {...part.title2} {...head} />}
              {shown("text2") && <FitText {...part.text2} {...rows} />}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    // the outer box is the container; cqw inside resolve against it (never against the box itself)
    <div className="relative size-full" {...root}>
      {pen}
      <div
        className={`flex size-full flex-col gap-[5cqw] px-[8cqw] pb-[8cqw] ${look === "frame" || look === "two" ? (topInset ? "pt-[21cqw]" : "pt-[4.7cqw]") : topInset ? "pt-[25cqw]" : "pt-[10cqw]"}`}
        style={{ background: tone.bg, color: tone.ink, ["--story-accent" as string]: tone.accent }}
      >
        {look === "frame" ? (
          // passe-partout: the picture takes the page, less what the words need; alone it has an even margin
          <>
            {inset(media, mediaGestures, `-mx-[3.3cqw] min-h-0 flex-1 ${has.body || has.line ? "" : "-mb-[3.3cqw]"}`)}
            {has.body && <FitText {...words} boxClass="max-h-[58cqw] shrink-0" textClass="[text-wrap:pretty]" min={0.055} max={0.107} leading={smallLeading} />}
          </>
        ) : look === "two" ? (
          <div className="-mx-[3.3cqw] flex min-h-0 flex-1 flex-col gap-[3cqw]">
            {(open || media) && inset(media, mediaGestures, "min-h-0 flex-1")}
            {has.body && (
              <div className="shrink-0 px-[3.3cqw]">
                <FitText {...words} boxClass="max-h-[18cqw]" textClass="[text-wrap:pretty]" min={0.055} max={0.107} leading={titleLeading} />
              </div>
            )}
            {(open || media2) && inset(media2, mediaGestures2, "min-h-0 flex-1")}
          </div>
        ) : look === "print" ? (
          // a smaller picture with air around it, like a photo on a wall, and a few words under it
          <div className="flex min-h-0 flex-1 flex-col justify-center gap-[6cqw] px-[4cqw]">
            {inset(media, mediaGestures, "h-[95cqw] min-h-0")}
            {has.body && <FitText {...words} boxClass="max-h-[28cqw] shrink-0" textClass="text-center [text-wrap:balance]" min={0.055} max={0.078} leading={smallLeading} />}
            {line}
          </div>
        ) : look === "page" ? (
          <>
            <div className="min-h-0 flex-1">
              {shown("title") && <FitText {...part.title} boxClass="h-full" textClass="[text-wrap:pretty]" min={0.055} max={0.25} leading={titleLeading} />}
            </div>
            {shown("text") && <FitText {...part.text} align="end" boxClass="max-h-[36cqw] shrink-0" textClass="[text-wrap:pretty]" min={0.05} max={0.083} leading={smallLeading} />}
          </>
        ) : look === "step" ? (
          <>
            {(open || step) && (
              <p className={`shrink-0 font-serif text-[25cqw] leading-[.9] ${step ? "" : "opacity-55"}`} style={{ color: tone.accent }}>
                {parseInt(step) || 1}
              </p>
            )}
            {shown("title") && <FitText {...part.title} boxClass="max-h-[40cqw] shrink-0" textClass="[text-wrap:pretty]" min={0.055} max={0.143} leading={titleLeading} />}
            {shown("title") && shown("text") && <div className="shrink-0 border-t" style={{ borderColor: tone.rule }} />}
            <div className="min-h-0 flex-1">
              {shown("text") && <FitText {...part.text} boxClass="h-full" textClass="[text-wrap:pretty]" min={0.05} max={0.088} leading={smallLeading} />}
            </div>
          </>
        ) : look === "list" ? (
          <ListText body={body} onBody={edit?.onBody} ghost={ghost} rule={tone.rule} />
        ) : look === "drop" ? (
          // the essay's first paragraph: a blue initial over three lines. Plain text
          // while it's being written: a caret can't get in front of a floated initial
          <FitText
            {...words}
            boxClass="min-h-0 flex-1"
            textClass={
              body
                ? "tracking-normal [text-wrap:pretty] not-focus:first-letter:mr-[0.08em] not-focus:first-letter:text-(--story-accent) not-focus:first-letter:[-webkit-initial-letter:3] not-focus:first-letter:[initial-letter:3]"
                : ""
            }
            min={0.045}
            max={0.113}
            leading={dropLeading}
          />
        ) : (
          <FitText {...words} boxClass="min-h-0 flex-1" textClass="[text-wrap:pretty]" min={0.06} max={0.27} leading={paperLeading} />
        )}
        {look === "step"
          ? (open || place || step) && (
              <div className={`${smallLine} justify-between ${cornerButton ? "pr-[44px]" : ""}`}>
                {placeText}
                <SmallText value={step} prompt={prompts.step} label="Which step" onChange={edit?.onStep} ghost={ghost} />
              </div>
            )
          : look !== "print" && line}
      </div>
    </div>
  );
}

const titleLeading = () => 1.04;
const smallLeading = () => 1.2;
const dropLeading = () => 1.38;
const listLeading = () => 1.3;
const paperLeading = (r: number) => (r > 0.12 ? 1.07 : r > 0.08 ? 1.18 : 1.3);

/**
 * A place to write, straight on the story. Plain text; the browser owns the
 * words while you're in it (no caret jumps). `data-story-field` is how the
 * editor tells a text from the rest of the story.
 */
function Editable({
  value,
  onChange,
  prompt,
  label,
  single = false,
  small = false,
  className = "",
  innerRef,
  onFocus,
  onBlur,
}: {
  value: string;
  onChange: (text: string) => void;
  prompt: string;
  label: string;
  /** one line: Return finishes it */
  single?: boolean;
  /** the small line at the foot */
  small?: boolean;
  className?: string;
  innerRef?: RefObject<HTMLDivElement | null>;
  onFocus?: () => void;
  onBlur?: () => void;
}) {
  const own = useRef<HTMLDivElement>(null);
  const ref = innerRef ?? own;
  useLayoutEffect(() => {
    const el = ref.current;
    if (el && document.activeElement !== el && el.innerText.replace(/\n$/, "") !== value) el.textContent = value;
  }, [ref, value]);
  return (
    <div
      ref={ref}
      contentEditable={"plaintext-only" as unknown as boolean}
      suppressContentEditableWarning
      role="textbox"
      aria-multiline={!single}
      aria-label={label}
      data-story-field=""
      data-single={single || undefined}
      data-small={small || undefined}
      data-prompt={prompt}
      enterKeyHint={single ? "done" : undefined}
      onFocus={onFocus}
      onBlur={onBlur}
      onInput={(e) => {
        const v = e.currentTarget.innerText.replace(/\n$/, "");
        // an emptied box keeps a <br>; clear it so the prompt shows
        if (v === "") e.currentTarget.textContent = "";
        onChange(single ? v.replace(/\s*\n\s*/g, " ") : v);
      }}
      className={`cursor-text rounded-[1cqw] whitespace-pre-wrap outline-none [overflow-wrap:inherit] empty:before:opacity-55 empty:before:content-[attr(data-prompt)] focus:bg-current/10 focus:shadow-[0_0_0_1.4cqw_color-mix(in_srgb,currentColor_10%,transparent)] ${className}`}
    />
  );
}

function SmallText({ value, prompt, label, onChange, ghost }: { value: string; prompt: string; label: string; onChange?: (t: string) => void; ghost: boolean }) {
  // a small text is a small thing to hit: the space around it counts too
  if (onChange)
    return <Editable single small value={value} prompt={prompt} label={label} onChange={onChange} className="relative min-w-[12cqw] after:absolute after:-inset-x-2 after:-inset-y-3.5 last:text-right" />;
  if (!value && ghost) return <span className="opacity-55">{prompt}</span>;
  // an empty place still holds its side, so the time stays on the right
  return <span className="min-w-0 [overflow-wrap:anywhere]">{value}</span>;
}

/**
 * Text that fills its box: binary search on font size (as a share of the
 * box's width, between min and max) for the largest size whose text still
 * fits. Re-fits when the text, the box or the fonts change.
 */
function useFit(min: number, max: number, leading: (ratio: number) => number, content: unknown) {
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

  useLayoutEffect(() => fit(), [content, fit]);

  useEffect(() => {
    const b = box.current;
    if (!b) return;
    const ro = new ResizeObserver(() => fit());
    ro.observe(b);
    document.fonts?.ready.then(() => fit());
    // a font chosen later arrives after it is first drawn
    document.fonts?.addEventListener("loadingdone", fit);
    return () => {
      ro.disconnect();
      document.fonts?.removeEventListener("loadingdone", fit);
    };
  }, [fit]);

  return { box, text, fit };
}

function FitText({
  body,
  edit,
  ghost,
  prompt,
  label = "Story text",
  single,
  boxClass,
  textClass,
  min,
  max,
  leading,
  align = "start",
}: {
  body: string;
  edit?: (text: string) => void;
  ghost: boolean;
  prompt: string;
  label?: string;
  single?: boolean;
  boxClass: string;
  textClass: string;
  /** font size limits as a share of the box width */
  min: number;
  max: number;
  /** line height for a size (as a share of the width): tighter when large */
  leading: (ratio: number) => number;
  align?: "start" | "end";
}) {
  const { box, text, fit } = useFit(min, max, leading, body);
  const type = `w-full font-serif font-normal tracking-[-0.02em] ${textClass}`;
  return (
    // clip, with room around it for the mark on the text being written
    <div ref={box} className={`flex overflow-clip [overflow-clip-margin:2cqw] ${align === "end" ? "items-end" : "items-start"} ${boxClass}`}>
      {edit ? (
        // Drop cap draws its initial only when unfocused, so the size changes with focus
        <Editable innerRef={text} value={body} onChange={edit} prompt={prompt} label={label} single={single} className={type} onFocus={fit} onBlur={fit} />
      ) : (
        <div ref={text} className={`whitespace-pre-wrap ${type} ${!body && ghost ? "opacity-55" : ""}`}>
          {body || (ghost ? prompt : "")}
        </div>
      )}
    </div>
  );
}

/** List: a title, then numbered lines. The lines are plain text while you write them. */
function ListText({ body, onBody, ghost, rule }: { body: string; onBody?: (text: string) => void; ghost: boolean; rule: string }) {
  const [writing, setWriting] = useState(false);
  const { box, text } = useFit(0.045, 0.107, listLeading, `${body}|${writing}`);
  const lines = useRef<HTMLDivElement>(null);
  const prompts = storyPrompts("list");
  const raw = splitWords(body);
  const { title, items } = onBody ? { title: raw.title, items: parseListBody(`\n${raw.text}`).items } : parseListBody(body);
  const faint = `color-mix(in srgb, ${rule} 40%, transparent)`;

  useEffect(() => {
    if (writing) lines.current?.focus();
  }, [writing]);

  const numbered = (
    <ol>
      {items.map((item, i) => (
        <li key={i} className={`grid grid-cols-[1.6em_1fr] border-t py-[0.5em] ${title || onBody ? "" : "first:border-t-0 first:pt-0"}`} style={{ borderColor: faint }}>
          <span className="text-(--story-accent) [font-variant-numeric:oldstyle-nums]">{i + 1}</span>
          <span>{item}</span>
        </li>
      ))}
    </ol>
  );
  const heading = "pb-[0.4em] text-[1.4em] leading-[1.08]";

  return (
    <div ref={box} className="flex min-h-0 flex-1 items-start overflow-clip [overflow-clip-margin:2cqw]">
      <div ref={text} className="w-full font-serif font-normal tracking-[-0.02em]">
        {onBody ? (
          <div className={heading}>
            <Editable single value={raw.title} prompt={prompts.title} label="List title" onChange={(t) => onBody(joinWords(t, raw.text))} />
          </div>
        ) : (
          (title || ghost) && <p className={`${heading} ${title ? "" : "opacity-55"}`}>{title || prompts.title}</p>
        )}
        {onBody && (writing || items.length === 0) ? (
          <div className="border-t pt-[0.5em]" style={{ borderColor: faint }}>
            <Editable
              innerRef={lines}
              value={raw.text}
              prompt={prompts.text}
              label="List, one thing per line"
              className="leading-[1.9]"
              onChange={(t) => onBody(joinWords(raw.title, t))}
              onFocus={() => setWriting(true)}
              onBlur={() => setWriting(false)}
            />
          </div>
        ) : onBody ? (
          <div role="button" tabIndex={0} aria-label="List, one thing per line" data-story-field="" className="cursor-text outline-none" onClick={() => setWriting(true)} onFocus={() => setWriting(true)}>
            {numbered}
          </div>
        ) : items.length > 0 ? (
          numbered
        ) : ghost ? (
          <p className="border-t pt-[0.5em]" style={{ borderColor: faint }}>
            <span className="opacity-55">{prompts.text}</span>
          </p>
        ) : null}
      </div>
    </div>
  );
}
