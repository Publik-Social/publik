"use client";

import { ArrowDown, ArrowUp, Plus, X } from "lucide-react";
import { useEffect, useImperativeHandle, useRef, useState, useTransition, type RefObject } from "react";
import { addPickAction, addPickHeadingAction, choosePickAction, savePicksAction, throwAwayAction } from "@/app/write/picks-actions";
import { ActorAvatar } from "@/components/actor-avatar";
import { Person } from "@/components/person";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cardHost } from "@/lib/link-card";
import { isList, sizes, type Size } from "@/lib/pick-size";
import { pickView, type Choice, type Pick } from "@/lib/pick-view";

export type Picks = { heading: string; items: Pick[] };
/** For the essay editor: saves what isn't saved yet; false when that failed. */
export type SavePicks = () => Promise<boolean>;

export const PICKS_HEADING = "Also this week";
const SAVE_AFTER = 900;
const FAILED = "That didn’t work. Check your connection and try again.";

/**
 * Under the essay's text: posts and links she passes on, with her words on
 * why. What she has collected, and her own latest posts, stand ready to add. On a
 * draft they save themselves; on a published essay with Update, like the text.
 */
export function PicksEditor({
  essay,
  first,
  choices,
  alone,
  autosave,
  everyone,
  saveRef,
  onChange,
}: {
  /** the essay's id, saving it first if it has none; null when that can't be done */
  essay: () => Promise<string | null>;
  first: Picks;
  /** collected, and her own posts since the last newsletter */
  choices: Choice[];
  /** a newsletter, whose title is the heading */
  alone: boolean;
  autosave: boolean;
  /** the essay is for supporters, and these aren't */
  everyone: boolean;
  saveRef: RefObject<SavePicks | null>;
  /** how many links there are, and whether some of it isn't saved */
  onChange: (links: number, unsaved: boolean) => void;
}) {
  const [now, setNow] = useState(first);
  const [ready, setReady] = useState(choices);
  const [busy, setBusy] = useState<string | null>(null);
  const [link, setLink] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  /** links whose line she is about to write */
  const [quoting, setQuoting] = useState<string[]>([]);
  const [adding, startAdding] = useTransition();
  // what is on the page right now, for what runs after a wait
  const latest = useRef(now);
  const removed = useRef<string[]>([]);
  const saved = useRef(now);

  const change = (next: Partial<Picks>) => {
    latest.current = { ...latest.current, ...next };
    setNow(latest.current);
    onChange(latest.current.items.filter((i) => i.kind === "link").length, true);
  };
  const changeItem = (id: string, next: Partial<Pick>) => change({ items: latest.current.items.map((i) => (i.id === id ? { ...i, ...next } : i)) });

  const store: SavePicks = async () => {
    const what = latest.current;
    if (what === saved.current) return true;
    const id = await essay();
    const gone = removed.current;
    const ok =
      id != null &&
      (await savePicksAction(id, { heading: what.heading, items: what.items.map(({ id, title, why, quote, size }) => ({ id, title, why, quote, size })), removed: gone }).catch(() => false));
    if (!ok) {
      setProblem("This part isn’t saved yet. It’s tried again when you change something.");
      return false;
    }
    saved.current = what;
    removed.current = removed.current.filter((r) => !gone.includes(r));
    setProblem(null);
    onChange(latest.current.items.filter((i) => i.kind === "link").length, latest.current !== what);
    return true;
  };
  useImperativeHandle(saveRef, () => store);
  const latestStore = useRef(store);
  useEffect(() => {
    latestStore.current = store;
  });

  useEffect(() => {
    if (!autosave || now === saved.current) return;
    const timer = setTimeout(() => void latestStore.current(), SAVE_AFTER);
    return () => clearTimeout(timer);
  }, [now, autosave]);

  const add = (what: "link" | "heading") =>
    startAdding(async () => {
      setProblem(null);
      const id = await essay();
      if (!id) return setProblem("Give it a title at the top first. Then it can be saved.");
      const made = await (what === "link" ? addPickAction(id, link) : addPickHeadingAction(id)).catch(() => null);
      if (!made || made === "gone") return setProblem(FAILED);
      if (made === "link") return setProblem("That doesn’t look like a link.");
      if (made === "full") return setProblem("That’s as many as fit.");
      if (what === "link") setLink("");
      change({ items: [...latest.current.items, made] });
    });

  const choose = (c: Choice) =>
    startAdding(async () => {
      setProblem(null);
      setBusy(c.id);
      try {
        const id = await essay();
        if (!id) return setProblem("Give it a title at the top first. Then it can be saved.");
        const made = await choosePickAction(id, c).catch(() => null);
        if (!made || made === "gone") return setProblem(FAILED);
        if (made === "full") return setProblem("That’s as many as fit.");
        setReady((all) => all.filter((r) => r.id !== c.id));
        change({ items: [...latest.current.items, made] });
      } finally {
        setBusy(null);
      }
    });

  const discard = (c: Choice) => {
    setReady((all) => all.filter((r) => r.id !== c.id));
    void throwAwayAction(c.id).catch(() => setReady((all) => [c, ...all]));
  };

  const move = (n: number, by: -1 | 1) => {
    const items = [...latest.current.items];
    [items[n], items[n + by]] = [items[n + by], items[n]];
    change({ items });
  };

  const remove = (id: string) => {
    removed.current = [...removed.current, id];
    change({ items: latest.current.items.filter((i) => i.id !== id) });
  };

  const items = now.items;
  const shown = sizes(items);
  const list = isList(items);

  return (
    <section aria-label="Picks" className="flex flex-col gap-5">
      {!alone && (
        <input
          aria-label="Heading over this part"
          placeholder={PICKS_HEADING}
          maxLength={200}
          value={now.heading}
          onChange={(e) => change({ heading: e.target.value })}
          className="w-full bg-transparent font-serif text-[30px] leading-tight tracking-[-0.022em] outline-none placeholder:text-muted-foreground/50"
        />
      )}
      {items.length > 0 && (
        <ol className={`divide-y border-b ${alone ? "" : "border-t"}`}>
          {items.map((item, n) => (
            <li key={item.id} className={item.kind === "heading" ? "pt-7 pb-3" : "py-7"}>
              <Written item={item} size={shown[n]} list={list} onChange={(next) => changeItem(item.id, next)} quoting={quoting.includes(item.id)} />
              <div className={`flex flex-wrap items-center gap-x-2 gap-y-1 ${item.post && !item.picture_width && pickView(item).credit && !pickView(item).reader ? "pointer-events-none -mt-6" : "mt-3"}`}>
                {item.picture_width && <SizeChoice value={shown[n]} title={pickView(item).lead?.text ?? ""} onChange={(size) => changeItem(item.id, { size })} />}
                {item.kind === "link" && !item.post && !item.quote && !quoting.includes(item.id) && (
                  <Button type="button" variant="ghost" size="sm" className={item.picture_width ? "" : "-ml-2.5"} onClick={() => setQuoting((all) => [...all, item.id])}>
                    Quote a line
                  </Button>
                )}
                <span className="pointer-events-auto -mr-2 ml-auto flex text-muted-foreground">
                  <Button type="button" variant="ghost" size="icon" aria-label="Move up" title="Move up" disabled={n === 0} onClick={() => move(n, -1)}>
                    <ArrowUp />
                  </Button>
                  <Button type="button" variant="ghost" size="icon" aria-label="Move down" title="Move down" disabled={n === items.length - 1} onClick={() => move(n, 1)}>
                    <ArrowDown />
                  </Button>
                  <Button type="button" variant="ghost" size="icon" aria-label="Remove" title="Remove" onClick={() => remove(item.id)}>
                    <X />
                  </Button>
                </span>
              </div>
            </li>
          ))}
        </ol>
      )}
      <Ready all={ready} busy={busy} disabled={adding} onAdd={choose} onDiscard={discard} />
      <div className="flex flex-col gap-1.5">
        <form
          className="flex flex-wrap gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!adding && link.trim()) add("link");
          }}
        >
          <Input className="flex-1 basis-[200px]" aria-label="Paste a link" placeholder="Paste a link" inputMode="url" autoCapitalize="none" autoCorrect="off" value={link} onChange={(e) => setLink(e.target.value)} />
          <Button type="submit" size="lg" variant="secondary" disabled={adding || !link.trim()}>
            {adding ? "Adding…" : "Add"}
          </Button>
          {items.length > 0 && (
            <Button type="button" size="lg" variant="ghost" disabled={adding} onClick={() => add("heading")}>
              Add a heading
            </Button>
          )}
        </form>
        <p role="status" className={`text-xs ${problem ? "font-medium text-destructive" : "text-muted-foreground"}`}>
          {problem ?? (everyone ? "Everyone sees these, also those who only get the opening." : "Choose “Add to newsletter” on any post in your feed, and it waits for you here.")}
        </p>
      </div>
    </section>
  );
}

/** Written straight on the page: it looks as it will when it's sent, and is a field when she presses it. */
function Field({ label, value, onChange, max, placeholder, line = false, autoFocus, className }: { label: string; value: string; onChange: (value: string) => void; max: number; placeholder: string; line?: boolean; autoFocus?: boolean; className: string }) {
  return (
    <textarea
      rows={1}
      aria-label={label}
      placeholder={placeholder}
      maxLength={max}
      value={value}
      autoFocus={autoFocus}
      onChange={(e) => onChange(line ? e.target.value.replace(/\s*\n\s*/g, " ") : e.target.value)}
      onKeyDown={(e) => line && e.key === "Enter" && e.preventDefault()}
      className={`-mx-2 field-sizing-content block w-[calc(100%+16px)] resize-none rounded-lg bg-transparent px-2 py-1 font-serif outline-none transition-colors placeholder:text-muted-foreground/70 hover:bg-muted/50 focus:bg-muted/70 ${className}`}
    />
  );
}

const small = "text-[14px] leading-5 text-muted-foreground";

/** One pick as it looks in the newsletter (components/picks), with her words to write in. */
function Written({ item, size, list, quoting, onChange }: { item: Pick; size: Size; list: boolean; quoting: boolean; onChange: (next: Partial<Pick>) => void }) {
  if (item.kind === "heading") {
    return <Field line label="Heading" placeholder="A heading" max={200} value={item.title} onChange={(title) => onChange({ title })} className="text-[25px] leading-tight tracking-[-0.018em]" />;
  }
  const { lead, by, credit, reader, over, marked } = pickView(item);
  const face = (width: number) => by?.face && <ActorAvatar src={`/api/letter/${item.id}?face`} name={by.name} size={width} />;
  const titled = `leading-[1.2] tracking-[-0.015em] ${size === "large" ? "text-[29px] sm:text-[32px]" : list ? "text-[21px]" : "text-[25px]"}`;
  const says = {
    quote: `italic leading-[1.22] tracking-[-0.015em] ${list ? "text-[24px]" : "text-[29px] sm:text-[33px]"}`,
    big: `leading-[1.27] tracking-[-0.015em] whitespace-pre-line ${list ? "text-[22px]" : "text-[27px] sm:text-[31px]"}`,
    title: titled,
    text: "text-[18px] leading-[1.5] whitespace-pre-line text-ink-2",
  };
  const why = (
    <Field
      label={`Why ${lead?.text ?? by?.name ?? ""}`.trim()}
      placeholder={reader === "comment" ? "Answer it, if you like" : reader === "meet" ? `Introduce ${by!.name.split(/\s+/)[0]} in your own words` : item.post?.mine ? "Say something about it, if you like" : "Why did you pick it?"}
      max={2000}
      value={item.why}
      onChange={(why) => onChange({ why })}
      className="text-[18px] leading-[1.5] text-ink-2"
    />
  );
  // eslint-disable-next-line @next/next/no-img-element
  const picture = size === "large" && item.picture_width && <img src={`/api/letter/${item.id}`} alt="" className="w-full rounded-(--r-media) bg-muted" />;
  const link = (what: string, className: string) => (
    <a href={item.url ?? undefined} target="_blank" rel="noopener noreferrer" className={`block truncate hover:underline ${className}`}>
      {what}
    </a>
  );

  if (reader === "comment") {
    return (
      <>
        <p className={small}>{over}</p>
        {marked && (
          <p className="mt-2 font-serif text-[16.5px] leading-[1.6] text-ink-2">
            <span className="rounded-[5px] bg-mark box-decoration-clone px-1 py-0.5">{marked}</span>
          </p>
        )}
        {lead && <p className={`mt-2 font-serif break-words ${says[lead.as]}`}>{lead.text}</p>}
        <Person name={by!.name} className="mt-3 mb-2.5" />
        {why}
      </>
    );
  }
  if (reader === "meet") {
    return (
      <div className="flex items-center gap-5 sm:gap-7">
        {by!.face && (
          <>
            <span className="sm:hidden">{face(104)}</span>
            <span className="max-sm:hidden">{face(136)}</span>
          </>
        )}
        <div className="min-w-0 flex-1">
          <p className={small}>{over}</p>
          <p className="mt-0.5 font-serif text-[29px] leading-[1.1] tracking-[-0.02em] sm:text-[34px]">{by!.name}</p>
          {by!.from && <p className={`mt-1 ${small}`}>{by!.from}</p>}
          <div className="mt-1.5">{why}</div>
          {credit && link(credit, `mt-1 ${small}`)}
        </div>
      </div>
    );
  }
  return (
    <>
      {by && <div className="mb-3">{why}</div>}
      {by && <Person src={by.face ? `/api/letter/${item.id}?face` : null} name={by.name} line={by.from} className="mb-3" />}
      {!by && picture && <div className="mb-3">{picture}</div>}
      <div className="flex items-start justify-between gap-5">
        <div className="min-w-0 flex-1">
          {item.post ? (
            lead && <p className={`font-serif break-words ${says[lead.as]}`}>{lead.text}</p>
          ) : item.quote || quoting ? (
            <Field key="line" line label="A line from it" placeholder="A line from it, instead of the title" autoFocus={!item.quote} max={600} value={item.quote} onChange={(quote) => onChange({ quote })} className={says.quote} />
          ) : (
            <Field key="title" line label="Title of the link" placeholder={cardHost(item.url ?? "")} max={200} value={item.title} onChange={(title) => onChange({ title })} className={titled} />
          )}
          {!by && <div className="mt-0.5">{why}</div>}
          {credit && link(credit, `mt-1 ${small}`)}
        </div>
        {size === "small" && item.picture_width && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={`/api/letter/${item.id}?square`} alt="" className="mt-1 size-[104px] shrink-0 rounded-[14px] bg-muted sm:size-[136px]" />
        )}
      </div>
      {by && picture && <div className="mt-4">{picture}</div>}
    </>
  );
}

/** Ready to add: what she collected first, then her own posts. */
function Ready({ all, busy, disabled, onAdd, onDiscard }: { all: Choice[]; busy: string | null; disabled: boolean; onAdd: (c: Choice) => void; onDiscard: (c: Choice) => void }) {
  const groups = [
    { title: "You’ve collected", items: all.filter((c) => c.collected) },
    { title: "Your latest posts", items: all.filter((c) => !c.collected) },
  ].filter((g) => g.items.length > 0);
  if (!groups.length) return null;
  return (
    <div className="mt-3 flex flex-col gap-7">
      {groups.map((g) => (
        <section key={g.title} aria-label={g.title}>
          <h3 className="font-serif text-[22px] leading-[26px] tracking-[-0.015em]">{g.title}</h3>
          <ul className="mt-3 grid gap-2.5 sm:grid-cols-2">
            {g.items.map((c) => (
              <li key={c.id} className="relative">
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => onAdd(c)}
                  aria-label={`Add ${c.text || c.credit}`}
                  className={`flex h-full w-full items-start gap-3 rounded-(--r-media) border bg-card p-4 text-left transition-colors hover:border-input ${c.collected ? "pr-11" : ""} ${busy === c.id ? "opacity-50" : ""}`}
                >
                  <span className="min-w-0 flex-1">
                    <span className="line-clamp-2 font-serif text-[18px] leading-[1.25] tracking-[-0.01em] break-words">{c.text}</span>
                    <span className="mt-1 block truncate text-[13px] text-muted-foreground">{c.credit}</span>
                  </span>
                  {c.picture ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={c.picture} alt="" loading="lazy" className="size-[72px] shrink-0 rounded-xl bg-muted object-cover" />
                  ) : (
                    !c.collected && <Plus aria-hidden className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                  )}
                </button>
                {c.collected && (
                  <Button type="button" variant="ghost" size="icon" aria-label={`Don’t keep ${c.text || c.credit}`} title="Don’t keep it" className="absolute top-1 right-1" onClick={() => onDiscard(c)}>
                    <X />
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

const CHOICES: [Size, string][] = [
  ["large", "Large"],
  ["small", "Small"],
  ["words", "Words"],
];

/** The picture across the letter, beside the words, or not at all. */
function SizeChoice({ value, title, onChange }: { value: Size; title: string; onChange: (size: Size) => void }) {
  return (
    <span role="group" aria-label={`Size of ${title}`} className="flex gap-0.5 rounded-lg bg-muted p-1">
      {CHOICES.map(([size, label]) => (
        <button
          key={size}
          type="button"
          aria-pressed={value === size}
          onClick={() => onChange(size)}
          className={`flex h-8 items-center gap-1.5 rounded-md px-2.5 text-[13px] font-medium transition-colors ${value === size ? "bg-card text-foreground ring-1 ring-border" : "text-muted-foreground hover:text-foreground"}`}
        >
          <SizeMark size={size} />
          {label}
        </button>
      ))}
    </span>
  );
}

function SizeMark({ size }: { size: Size }) {
  return (
    <svg aria-hidden className="max-sm:hidden" width="18" height="14" viewBox="0 0 18 14" fill="currentColor">
      {size === "large" && (
        <>
          <rect x="1" y="0" width="16" height="9" rx="2.5" />
          <rect x="1" y="11.5" width="11" height="1.6" rx=".8" />
        </>
      )}
      {size === "small" && (
        <>
          <rect x="0" y="2" width="8" height="1.6" rx=".8" />
          <rect x="0" y="6.2" width="8" height="1.6" rx=".8" />
          <rect x="0" y="10.4" width="6" height="1.6" rx=".8" />
          <rect x="10.5" y="2" width="7" height="10" rx="2" />
        </>
      )}
      {size === "words" && (
        <>
          <rect x="1" y="2" width="16" height="1.6" rx=".8" />
          <rect x="1" y="6.2" width="16" height="1.6" rx=".8" />
          <rect x="1" y="10.4" width="11" height="1.6" rx=".8" />
        </>
      )}
    </svg>
  );
}
