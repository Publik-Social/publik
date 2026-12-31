"use client";

import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { MessageSquare, Send, Trash2 } from "lucide-react";
import { answerCommentAction, commentAction, deleteCommentAction, forgetCommenterAction, letInAction, lineLinkAction, mailFriendAction } from "@/app/a/actions";
import { blockOf, findWords, highlightsOff, highlightsOn, markedIn, onHighlights, readText, showHighlights } from "@/components/highlights";
import { Person } from "@/components/person";
import { ToNewsletter } from "@/components/to-newsletter";
import { Sheet } from "@/components/sheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { COMMENT_MAX, type Commenter, type EssayComment, type SentLine } from "@/lib/comment-view";
import type { CommentAnswer, CommentInput, SendAnswer } from "@/lib/comments";

/**
 * Comments beside an essay, and a sentence sent to a friend (lib/comments).
 * Reading comes first: nothing shows in the text until somebody turns on
 * "3 comments" by the byline, or opens a link to one comment or one friend's line.
 */
type Marked = { quote: string; prefix: string };
type Tools = {
  essay: string;
  title: string;
  /** her name, over her answers */
  writer: string;
  /** and her face beside them */
  face?: string | null;
  comments: EssayComment[];
  who: Commenter;
  /** a reader's words can be posted here; a draft and her own always can */
  open: boolean;
  /** sending works for essays everyone can open */
  sendable: boolean;
  byEmail: boolean;
  start: (what: "comment" | "send", marked?: Marked) => void;
};
const Context = createContext<Tools | null>(null);
const useTools = () => useContext(Context)!;

export function Commenting({
  essay,
  title,
  writer,
  face,
  comments,
  who,
  open,
  sendable,
  byEmail,
  post,
  children,
}: Omit<Tools, "start"> & {
  /** on a shared draft, where comments go; otherwise they're comments on the published essay */
  post?: (input: CommentInput) => Promise<CommentAnswer>;
  children: React.ReactNode;
}) {
  const [sheet, setSheet] = useState<{ what: "comment" | "send"; marked: Marked } | null>(null);
  const start = (what: "comment" | "send", marked: Marked = { quote: "", prefix: "" }) => setSheet({ what, marked: { quote: marked.quote, prefix: marked.prefix } });
  // the links at the end of the essay's email
  useEffect(() => {
    const wanted = new URLSearchParams(location.search).get("do");
    if ((wanted === "comment" && open) || (wanted === "send" && sendable)) {
      const t = setTimeout(() => setSheet({ what: wanted, marked: { quote: "", prefix: "" } }), 0);
      history.replaceState(null, "", location.pathname + location.hash);
      return () => clearTimeout(t);
    }
  }, [open, sendable]);
  const close = () => {
    setSheet(null);
    getSelection()?.removeAllRanges();
  };
  return (
    <Context value={{ essay, title, writer, face, comments, who, open, sendable, byEmail, start }}>
      {children}
      {sheet?.what === "comment" && <WriteComment marked={sheet.marked} post={post} onClose={close} />}
      {sheet?.what === "send" && <SendToFriend marked={sheet.marked} onClose={close} />}
    </Context>
  );
}

/** By the byline. It isn't there before the first comment on a sentence. */
export function HighlightsSwitch() {
  const { comments } = useTools();
  const on = useSyncExternalStore(onHighlights, highlightsOn, highlightsOff);
  if (!comments.some((c) => c.quote)) return null;
  return (
    <Button type="button" variant="secondary" size="sm" aria-pressed={on} aria-label={`Comments beside the text: ${comments.length}`} onClick={() => showHighlights(!on)}>
      <MessageSquare className="size-3.5" strokeWidth={1.7} />
      {on ? "Hide comments" : comments.length === 1 ? "1 comment" : `${comments.length} comments`}
    </Button>
  );
}

/* ---- in the text ---- */

type Box = { left: number; top: number; width: number; height: number };
type Group = { key: string; quote: string; prefix: string; comments: EssayComment[] };
type Placed = Group & { boxes: Box[]; top: number; end: number; block: Element | null };

const groupsOf = (comments: EssayComment[]): Group[] => {
  const groups = new Map<string, Group>();
  for (const c of comments) {
    if (!c.quote) continue;
    const key = `${c.quote}\n${c.prefix}`;
    const group = groups.get(key);
    if (group) group.comments.push(c);
    else groups.set(key, { key, quote: c.quote, prefix: c.prefix, comments: [c] });
  }
  return [...groups.values()];
};

/** Wide enough for comments in the margin: the text, and 260 px beside it. */
const MARGIN = "(min-width: 1240px)";
const onWide = (l: () => void) => {
  const m = matchMedia(MARGIN);
  m.addEventListener("change", l);
  return () => m.removeEventListener("change", l);
};

/** Around the essay's text: draws the highlights behind it, the comments beside or under it, and offers to comment on what's marked. */
export function CommentedText({ line, children }: { line?: SentLine | null; children: React.ReactNode }) {
  const { comments, start, open, sendable } = useTools();
  const root = useRef<HTMLDivElement>(null);
  const on = useSyncExternalStore(onHighlights, highlightsOn, highlightsOff);
  const wide = useSyncExternalStore(onWide, () => matchMedia(MARGIN).matches, () => false);
  const [placed, setPlaced] = useState<Placed[]>([]);
  const [chosen, setChosen] = useState<string | null>(null);
  const [marked, setMarked] = useState<(Marked & { rect: DOMRect }) | null>(null);

  // measured again whenever the text gets another shape
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const wanted: Group[] = line?.quote
      ? [{ key: "line", quote: line.quote, prefix: line.prefix, comments: [{ id: "line", quote: line.quote, prefix: line.prefix, words: line.words, name: line.name, mine: false, at: "", answer: null, waiting: false, may_quote: false }] }]
      : on
        ? groupsOf(comments)
        : [];
    const measure = () => {
      if (!wanted.length) return setPlaced([]);
      const text = readText(el);
      const base = el.getBoundingClientRect();
      setPlaced(
        wanted
          .flatMap((g): Placed[] => {
            const range = findWords(text, g.quote, g.prefix);
            if (!range) return [];
            const boxes = merge([...range.getClientRects()].filter((r) => r.width > 1).map((r) => ({ left: r.left - base.left, top: r.top - base.top, width: r.width, height: r.height })));
            if (!boxes.length) return [];
            return [{ ...g, boxes, top: boxes[0].top, end: boxes.at(-1)!.top, block: blockOf(range.endContainer) }];
          })
          .sort((a, b) => a.top - b.top || a.boxes[0].left - b.boxes[0].left),
      );
    };
    measure();
    const seen = new ResizeObserver(measure);
    for (const body of el.querySelectorAll(".article-body")) seen.observe(body);
    void document.fonts?.ready.then(measure);
    return () => seen.disconnect();
  }, [comments, on, line, wide]);

  // a link to one comment, or to a friend's line, opens where it is
  const went = useRef(false);
  useEffect(() => {
    const id = /^#c-([\w-]+)$/.exec(location.hash)?.[1];
    if (id && comments.some((c) => c.id === id && c.quote) && !went.current) showHighlights(true);
  }, [comments]);
  useEffect(() => {
    if (went.current || !placed.length) return;
    const id = /^#c-([\w-]+)$/.exec(location.hash)?.[1];
    const goal = line ? placed[0] : placed.find((g) => g.comments.some((c) => c.id === id));
    if (!goal) return;
    went.current = true;
    const top = root.current!.getBoundingClientRect().top + scrollY + goal.top;
    scrollTo({ top: top - innerHeight / 3 });
    const t = setTimeout(() => setChosen(goal.key), 0);
    return () => clearTimeout(t);
  }, [placed, line]);

  // marked words: a small bar over them, or along the bottom of a phone
  useEffect(() => {
    if (!open && !sendable) return;
    let t: ReturnType<typeof setTimeout>;
    const look = () => {
      clearTimeout(t);
      t = setTimeout(() => {
        const found = root.current && markedIn(root.current);
        setMarked(found && found.quote.length > 1 ? found : null);
      }, 180);
    };
    document.addEventListener("selectionchange", look);
    return () => {
      clearTimeout(t);
      document.removeEventListener("selectionchange", look);
    };
  }, [open, sendable]);

  const press = (e: React.MouseEvent) => {
    if ((e.target as Element).closest("a, button, [data-comments]") || !getSelection()?.isCollapsed) return;
    const base = root.current!.getBoundingClientRect();
    const x = e.clientX - base.left;
    const y = e.clientY - base.top;
    setChosen(placed.find((g) => g.boxes.some((b) => x >= b.left - 3 && x <= b.left + b.width + 3 && y >= b.top && y <= b.top + b.height))?.key ?? null);
  };

  return (
    <div ref={root} className="relative isolate" onClick={press}>
      <div aria-hidden className="absolute inset-0 -z-10">
        {placed.flatMap((g) =>
          g.boxes.map((b, i) => (
            <span key={`${g.key}${i}`} className={`absolute rounded-[5px] transition-colors ${chosen === g.key ? "bg-mark-strong" : "bg-mark"}`} style={{ left: b.left - 3, top: b.top, width: b.width + 6, height: b.height }} />
          )),
        )}
      </div>
      {children}
      {placed.length > 0 && (wide ? <Margin placed={placed} chosen={chosen} onChoose={setChosen} /> : placed.map((g) => g.block && <Under key={g.key} group={g} chosen={chosen === g.key} onChoose={setChosen} />))}
      {marked && marked.quote.length <= COMMENT_MAX.quote && (
        <div
          data-comments
          className="z-40 flex divide-x rounded-(--r-media) border bg-card shadow-lg max-sm:fixed max-sm:inset-x-4 max-sm:bottom-[max(1rem,env(safe-area-inset-bottom))] sm:fixed"
          style={typeof window !== "undefined" && innerWidth >= 640 ? { left: Math.max(12, Math.min(innerWidth - 300, marked.rect.left + marked.rect.width / 2 - 140)), top: Math.max(68, marked.rect.top - 54) } : undefined}
          onMouseDown={(e) => e.preventDefault()}
        >
          {open && (
            <button type="button" className="flex h-11 flex-1 items-center justify-center gap-2 px-4 text-[14px] font-medium whitespace-nowrap hover:bg-muted" onClick={() => start("comment", marked)}>
              <MessageSquare className="size-4" strokeWidth={1.6} /> Comment
            </button>
          )}
          {sendable && (
            <button type="button" className="flex h-11 flex-1 items-center justify-center gap-2 px-4 text-[14px] font-medium whitespace-nowrap hover:bg-muted" onClick={() => start("send", marked)}>
              <Send className="size-4" strokeWidth={1.6} /> Send to a friend
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/** One box a line, though bold words and links come as boxes of their own. */
function merge(boxes: Box[]): Box[] {
  const out: Box[] = [];
  for (const b of boxes.sort((a, z) => a.top - z.top || a.left - z.left)) {
    const last = out.at(-1);
    if (last && Math.abs(last.top + last.height / 2 - (b.top + b.height / 2)) < Math.max(last.height, b.height) / 2) {
      const right = Math.max(last.left + last.width, b.left + b.width);
      const bottom = Math.max(last.top + last.height, b.top + b.height);
      last.left = Math.min(last.left, b.left);
      last.top = Math.min(last.top, b.top);
      last.width = right - last.left;
      last.height = bottom - last.top;
    } else out.push({ ...b });
  }
  return out;
}

const NoteOf = ({ group, all, onAll }: { group: Group; all: boolean; onAll: () => void }) => {
  const { writer, face } = useTools();
  const shown = all ? group.comments : group.comments.slice(0, 1);
  return (
    <>
      {shown.map((c) => (
        <span key={c.id} className="block [&+span]:mt-5">
          <Person src={c.mine ? face : null} name={c.name} size={30} />
          <span className="mt-1 block font-serif text-[17.5px] leading-[1.42] break-words whitespace-pre-line">{c.words}</span>
          {c.answer && all && (
            <span className="mt-3.5 block">
              <Person src={face} name={writer} size={30} />
              <span className="mt-1.5 block font-serif text-[17.5px] leading-[1.42] break-words whitespace-pre-line">{c.answer}</span>
            </span>
          )}
        </span>
      ))}
      {!all && (group.comments.length > 1 || shown[0]?.answer) && (
        <button type="button" onClick={onAll} className="mt-1.5 block text-[13.5px] text-muted-foreground hover:text-foreground">
          {group.comments.length > 1 ? `${group.comments.length - 1} more` : "Answered"}
        </button>
      )}
    </>
  );
};

/** Beside the text, at the height of the words, pushed down when two would meet. */
function Margin({ placed, chosen, onChoose }: { placed: Placed[]; chosen: string | null; onChoose: (key: string) => void }) {
  const notes = useRef(new Map<string, HTMLElement>());
  const [tops, setTops] = useState<Record<string, number>>({});
  useLayoutEffect(() => {
    let free = -Infinity;
    const next: Record<string, number> = {};
    for (const g of placed) {
      next[g.key] = Math.max(g.top, free);
      free = next[g.key] + (notes.current.get(g.key)?.offsetHeight ?? 0) + 28;
    }
    // eslint-disable-next-line react-hooks/set-state-in-effect -- where a note stands depends on how tall the ones above came out
    setTops(next);
  }, [placed, chosen]);
  return (
    <aside data-comments aria-label="Comments" className="absolute top-0 left-full ml-9 w-[236px]">
      {placed.map((g) => (
        <div
          key={g.key}
          ref={(el) => {
            if (el) notes.current.set(g.key, el);
            else notes.current.delete(g.key);
          }}
          onClick={() => onChoose(g.key)}
          className={`absolute w-full cursor-default border-l-2 pl-4 transition-colors ${chosen === g.key ? "border-highlight" : "border-transparent"}`}
          style={{ top: tops[g.key] ?? g.top }}
        >
          <NoteOf group={g} all={chosen === g.key} onAll={() => onChoose(g.key)} />
        </div>
      ))}
    </aside>
  );
}

/** On a phone: under the paragraph. The place is made in the essay's own HTML, which React leaves alone. */
function Under({ group, chosen, onChoose }: { group: Placed; chosen: boolean; onChoose: (key: string) => void }) {
  const [place, setPlace] = useState<HTMLElement | null>(null);
  const block = group.block;
  useLayoutEffect(() => {
    if (!block) return;
    const made = document.createElement("div");
    made.dataset.comments = "";
    // in a list or a quote it goes after the whole of it
    const after = block.closest("ul, ol, blockquote, figure") ?? block;
    let last: Element = after;
    while (last.nextElementSibling instanceof HTMLElement && last.nextElementSibling.dataset.comments != null) last = last.nextElementSibling;
    last.after(made);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the place only exists once it's in the essay
    setPlace(made);
    return () => made.remove();
  }, [block]);
  return (
    place &&
    createPortal(
      <div onClick={() => onChoose(group.key)} className={`my-5 border-l-2 pl-4 ${chosen ? "border-highlight" : "border-mark-strong"}`}>
        <NoteOf group={group} all={chosen} onAll={() => onChoose(group.key)} />
      </div>,
      place,
    )
  );
}

/* ---- after the essay ---- */

/** All of them, each under the sentence it's about, and the way to write one or send the essay on. */
export function CommentList({ passed = [], className = "" }: { passed?: { quote: string; times: number }[]; className?: string }) {
  const { comments, who, writer: name, face, open, sendable, start } = useTools();
  const writer = who.is === "writer";
  if (!open && !sendable && !comments.length) return null;
  return (
    <section id="comments" aria-label="Comments" className={`scroll-mt-24 ${className}`}>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 border-b border-foreground pb-3">
        <h2 className="font-serif text-[28px] leading-none tracking-[-0.02em]">{comments.length === 0 ? "Comments" : comments.length === 1 ? "1 comment" : `${comments.length} comments`}</h2>
        <span className="flex gap-2">
          {sendable && (
            <Button type="button" variant="secondary" size="sm" onClick={() => start("send")}>
              Send to a friend
            </Button>
          )}
          {open && (
            <Button type="button" variant="secondary" size="sm" onClick={() => start("comment")}>
              Comment
            </Button>
          )}
        </span>
      </div>
      {comments.length === 0 && open && <p className="py-4 font-serif text-[18px] leading-[1.45] text-ink-2">Mark a sentence to comment on it, or say what you think of the whole.</p>}
      <ol>
        {comments.map((c) => (
          <li key={c.id} id={`c-${c.id}`} className="scroll-mt-24 border-b py-7">
            {c.quote && (
              <p className="mb-3 line-clamp-3 font-serif text-[16.5px] leading-[1.6] text-ink-2">
                <mark className="rounded-[5px] bg-mark box-decoration-clone px-1 py-0.5 text-inherit">{c.quote}</mark>
              </p>
            )}
            <p className="font-serif text-[21px] leading-[1.38] tracking-[-0.008em] break-words whitespace-pre-line sm:text-[23px]">{c.words}</p>
            <Person className="mt-3" src={c.mine ? face : null} name={c.name} line={c.waiting && "Waiting for you"} size={34} />
            {c.answer && (
              <div className="mt-5 border-l-2 pl-5">
                <p className="font-serif text-[19px] leading-[1.42] break-words whitespace-pre-line">{c.answer}</p>
                <Person className="mt-2.5" src={face} name={name} size={34} />
              </div>
            )}
            {writer && <Hers comment={c} />}
          </li>
        ))}
      </ol>
      {writer && passed.length > 0 && (
        <div className="mt-7">
          <h3 className="text-sm font-medium">Sent to friends</h3>
          <ul className="mt-1.5">
            {passed.map((p) => (
              <li key={p.quote} className="flex items-baseline justify-between gap-4 border-b py-2.5">
                <span className={`line-clamp-2 min-w-0 font-serif text-[17px] leading-[1.4] ${p.quote ? "italic" : ""}`}>{p.quote || "The whole essay"}</span>
                <span className="shrink-0 text-[13.5px] text-muted-foreground tabular-nums">{p.times === 1 ? "Once" : `${p.times} times`}</span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-[13.5px] text-muted-foreground">Only you see this. It doesn&rsquo;t say who sent them.</p>
        </div>
      )}
    </section>
  );
}

/** What she can do with a comment, here and in Activity. */
export function Hers({ comment: c, essay }: { comment: EssayComment; essay?: string }) {
  const tools = useContext(Context);
  const id = essay ?? tools!.essay;
  const [answering, setAnswering] = useState(false);
  const [answer, setAnswer] = useState(c.answer ?? "");
  const [sure, setSure] = useState(false);
  const [busy, startBusy] = useTransition();
  const router = useRouter();
  const run = (work: Promise<void>) =>
    startBusy(async () => {
      await work.catch(() => {});
      setAnswering(false);
      setSure(false);
      router.refresh();
    });
  if (answering) {
    return (
      <form
        className="mt-3 flex flex-col items-start gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          run(answerCommentAction(id, c.id, answer));
        }}
      >
        <Textarea autoFocus aria-label={`Answer ${c.name}`} maxLength={COMMENT_MAX.words} value={answer} onChange={(e) => setAnswer(e.target.value)} className="font-serif text-[17px] sm:text-[17px]" />
        <span className="flex gap-2">
          <Button type="submit" size="sm" disabled={busy || (!answer.trim() && !c.answer)}>
            Answer
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => setAnswering(false)}>
            Cancel
          </Button>
        </span>
      </form>
    );
  }
  return (
    <div className="mt-2.5 flex flex-wrap gap-2">
      {c.waiting && (
        <Button type="button" size="sm" disabled={busy} onClick={() => run(letInAction(id, c.id))}>
          Show it
        </Button>
      )}
      {!c.mine && (
        <Button type="button" size="sm" variant="secondary" disabled={busy} onClick={() => setAnswering(true)}>
          {c.answer ? "Change your answer" : "Answer"}
        </Button>
      )}
      {c.may_quote && !c.waiting && <ToNewsletter what="comment" id={c.id} />}
      <Button type="button" size="sm" variant="ghost" title="Delete" disabled={busy} onClick={() => (sure ? run(deleteCommentAction(id, c.id)) : setSure(true))}>
        <Trash2 /> {sure ? "Press again to delete" : <span className="max-sm:sr-only">Delete</span>}
      </Button>
    </div>
  );
}

/* ---- writing ---- */

const Quoted = ({ children }: { children: string }) => <p className="mt-3 line-clamp-4 border-l-[3px] border-mark-strong pl-3 font-serif text-[17px] leading-[1.42] text-ink-2 italic">{children}</p>;
const Problem = ({ children }: { children: React.ReactNode }) => (
  <p role="alert" className="text-[13.5px] text-destructive">
    {children}
  </p>
);
const Heading = ({ children }: { children: React.ReactNode }) => <h2 className="font-serif text-[28px] leading-[1.1] tracking-[-0.02em]">{children}</h2>;
const Text = ({ children }: { children: React.ReactNode }) => <p className="mt-2 font-serif text-[18px] leading-[1.45] text-ink-2">{children}</p>;

const COMMENT_SAID: Partial<Record<CommentAnswer, string>> = {
  words: "Write something first.",
  name: "Write your name. It can’t have a web address in it.",
  address: "That doesn’t look like an email address.",
  nomail: "That address can’t get email. Check the part after the @.",
  place: "Those words have changed since you opened the page. Reload it and mark them again.",
  closed: "This essay can’t be commented on any more.",
  wait: "That’s a lot in a short time. Try again in a while.",
  failed: "That didn’t work. Try again in a moment.",
};

/** The words first. Who they are comes after, and only the first time. */
function WriteComment({ marked, post, onClose }: { marked: Marked; post?: (input: CommentInput) => Promise<CommentAnswer>; onClose: () => void }) {
  const { essay, who } = useTools();
  const router = useRouter();
  const [words, setWords] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [mayQuote, setMayQuote] = useState(false);
  const [answer, setAnswer] = useState<CommentAnswer | null>(null);
  const [busy, startBusy] = useTransition();
  const send = () =>
    startBusy(async () => {
      const input = { ...marked, words, name, email, mayQuote };
      const r = await (post ? post(input) : commentAction(essay, input)).catch((): CommentAnswer => "failed");
      setAnswer(r);
      if (r === "shown") {
        if (marked.quote) showHighlights(true);
        onClose();
        router.refresh();
      }
    });
  if (answer === "check" || answer === "waiting") {
    return (
      <Sheet label="Comment" onClose={onClose}>
        <Heading>{answer === "check" ? "Check your email." : "It’s with the writer."}</Heading>
        <Text>{answer === "check" ? `We sent a button to ${email}. Press it to post your comment. The writer reads a person’s first comment before it shows.` : "The writer reads a person’s first comment before it shows here. After that, yours show at once."}</Text>
        <Button type="button" className="mt-5" onClick={onClose}>
          Back to the essay
        </Button>
      </Sheet>
    );
  }
  return (
    <Sheet label="Comment" onClose={onClose}>
      <form
        className="flex flex-col"
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
      >
        <Heading>Comment</Heading>
        {marked.quote && <Quoted>{marked.quote}</Quoted>}
        <Textarea autoFocus aria-label="Your comment" placeholder="What do you think?" maxLength={COMMENT_MAX.words} value={words} onChange={(e) => setWords(e.target.value)} className="mt-4 max-h-[40vh] min-h-[96px] font-serif text-[18px] leading-[1.45] sm:text-[18px]" />
        {(who.is === "new" || who.is === "guest") && (
          <div className="mt-2.5 grid gap-2.5 sm:grid-cols-2">
            <Input aria-label="Your name" placeholder="Your name" autoComplete="name" maxLength={COMMENT_MAX.name} value={name} onChange={(e) => setName(e.target.value)} />
            {who.is === "new" && <Input type="email" aria-label="Your email address" placeholder="Your email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />}
          </div>
        )}
        {(who.is === "new" || who.is === "known") && !post && (
          <label className="mt-3 flex cursor-pointer items-start gap-2.5 text-[14px] leading-5 text-ink-2">
            <input type="checkbox" checked={mayQuote} onChange={(e) => setMayQuote(e.target.checked)} className="mt-px size-[18px] shrink-0 accent-[var(--action)]" />
            It may be in the writer&rsquo;s newsletter, with my name
          </label>
        )}
        <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2">
          <Button type="submit" disabled={busy || !words.trim()}>
            {busy ? "One moment…" : who.is === "new" ? "Continue" : "Post"}
          </Button>
          {who.is === "known" && <NotYou name={who.name} />}
          {who.is === "new" && !answer && <span className="text-[13.5px] text-muted-foreground">Only the writer sees your address.</span>}
        </div>
        {answer && COMMENT_SAID[answer] && (
          <div className="mt-3">
            <Problem>{COMMENT_SAID[answer]}</Problem>
          </div>
        )}
      </form>
    </Sheet>
  );
}

function NotYou({ name }: { name: string }) {
  const router = useRouter();
  return (
    <span className="text-[13.5px] text-muted-foreground">
      As {name}.{" "}
      <button type="button" className="underline underline-offset-2 hover:text-foreground" onClick={() => void forgetCommenterAction().then(() => router.refresh())}>
        Not you?
      </button>
    </span>
  );
}

const SEND_SAID: Record<Extract<SendAnswer, { ok: false }>["error"], string> = {
  name: "Write your name, so your friend knows who it’s from.",
  place: "Those words can’t be sent. They may be in the part for supporters, or have changed.",
  address: "Write your own email address, so your friend can answer you.",
  friend: "Your friend’s address doesn’t look right.",
  nomail: "One of those addresses can’t get email. Check the part after the @.",
  links: "A letter to a friend can’t have web addresses in it. The essay is linked already.",
  wait: "That’s a lot in a short time. Try again tomorrow, or send the link another way.",
  closed: "This essay can’t be sent any more.",
  failed: "That didn’t work. Try again in a moment.",
};

/** A line of their own, and then their own apps, or an email. */
function SendToFriend({ marked, onClose }: { marked: Marked; onClose: () => void }) {
  const { essay, title, who, byEmail } = useTools();
  const asked = who.is === "new" || who.is === "guest";
  const [words, setWords] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [friend, setFriend] = useState("");
  const [mail, setMail] = useState(false);
  const [problem, setProblem] = useState<keyof typeof SEND_SAID | null>(null);
  const [done, setDone] = useState<"copied" | "sent" | "check" | null>(null);
  const [link, setLink] = useState("");
  const [busy, startBusy] = useTransition();
  const input = { ...marked, words, name };

  const share = () =>
    startBusy(async () => {
      setProblem(null);
      const r = await lineLinkAction(essay, input).catch((): SendAnswer => ({ ok: false, error: "failed" }));
      if (!r.ok) return setProblem(r.error);
      if (!("href" in r)) return;
      const url = location.origin + r.href;
      setLink(url);
      if (navigator.share) {
        try {
          await navigator.share({ url, title, ...(words && { text: words }) });
          return onClose();
        } catch (e) {
          if ((e as Error).name === "AbortError") return;
        }
      }
      await navigator.clipboard?.writeText(words ? `${words}\n${url}` : url).then(
        () => setDone("copied"),
        () => {},
      );
    });
  const post = () =>
    startBusy(async () => {
      setProblem(null);
      const r = await mailFriendAction(essay, { ...input, email, friend }).catch((): SendAnswer => ({ ok: false, error: "failed" }));
      if (!r.ok) return setProblem(r.error);
      if ("mail" in r) setDone(r.mail);
    });

  if (done) {
    return (
      <Sheet label="Send to a friend" onClose={onClose}>
        <Heading>{done === "copied" ? "Copied." : done === "sent" ? "It’s on its way." : "Check your email."}</Heading>
        <Text>
          {done === "copied" ? "Paste it in a message to your friend. The essay opens where you marked it, with your line." : done === "sent" ? "Your friend’s answer comes straight to your own inbox." : `We sent a button to ${email}. Press it, and the essay goes to your friend.`}
        </Text>
        <Button type="button" className="mt-5" onClick={onClose}>
          Back to the essay
        </Button>
      </Sheet>
    );
  }
  return (
    <Sheet label="Send to a friend" onClose={onClose}>
      <form
        className="flex flex-col"
        onSubmit={(e) => {
          e.preventDefault();
          if (mail) post();
          else share();
        }}
      >
        <Heading>Send to a friend</Heading>
        {marked.quote ? <Quoted>{marked.quote}</Quoted> : <Text>{title}</Text>}
        <Textarea autoFocus aria-label="A line to your friend" placeholder="A line to your friend" maxLength={500} value={words} onChange={(e) => setWords(e.target.value)} className="mt-4 max-h-[30vh] min-h-[76px] font-serif text-[18px] leading-[1.45] sm:text-[18px]" />
        <div className="mt-2.5 grid gap-2.5">
          {asked && <Input aria-label="Your name" placeholder="Your name" autoComplete="name" maxLength={COMMENT_MAX.name} value={name} onChange={(e) => setName(e.target.value)} />}
          {mail && asked && <Input type="email" aria-label="Your email address" placeholder="Your email, for the answer" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />}
          {mail && <Input type="email" aria-label="Your friend’s email address" placeholder="Your friend’s email" autoComplete="off" value={friend} onChange={(e) => setFriend(e.target.value)} />}
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button type="submit" disabled={busy}>
            {busy ? "One moment…" : mail ? "Send it" : "Choose where to send it"}
          </Button>
          {byEmail && who.is !== "writer" && (
            <Button type="button" variant="secondary" onClick={() => setMail(!mail)}>
              {mail ? "Send it another way" : "Send it by email"}
            </Button>
          )}
        </div>
        {link && !done && <p className="mt-3 text-[13.5px] break-all text-muted-foreground select-all">{link}</p>}
        {problem && (
          <div className="mt-3">
            <Problem>{SEND_SAID[problem]}</Problem>
          </div>
        )}
      </form>
    </Sheet>
  );
}
