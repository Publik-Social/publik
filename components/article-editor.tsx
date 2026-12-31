"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { EditorContent, Extension, useEditor, useEditorState, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { Placeholder } from "@tiptap/extensions";
import {
  Bold,
  CalendarClock,
  Code2,
  Heading2,
  Heading3,
  ImagePlus,
  Italic,
  Link2,
  List,
  ListOrdered,
  Minus,
  Plus,
  Quote,
  Redo2,
  Strikethrough,
  Superscript,
  TextQuote,
  Underline,
  Undo2,
  X,
  Files,
  UserRoundCheck,
} from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { AudienceToggle, EssayAudienceToggle } from "@/components/audience-toggle";
import type { EssayAudience } from "@/lib/privacy";
import { addFootnote, canAddFootnote, Footnotes } from "@/components/footnotes";
import { footnotesForEditor, withoutFootnoteMarks } from "@/lib/footnotes";
import { drawLine, hasLine, SupportersLine } from "@/components/supporters-line";
import {
  publishArticleAction,
  saveArticleDraftAction,
  scheduleArticleAction,
  unscheduleArticleAction,
  updateArticleAction,
  type ArticleSave,
} from "@/app/actions";
import { localTime } from "@/components/local-time";
import type { Choice } from "@/lib/pick-view";
import { PICKS_HEADING, PicksEditor, type Picks, type SavePicks } from "@/components/picks-editor";
import { PublishDialog, type PublishChoice } from "@/components/publish-dialog";
import type { EmailChoice } from "@/lib/email/choice";
import { reloadIfStale } from "@/components/reload-on-update";
import { handedUsed, takeHanded, type Box } from "@/lib/handed-post";
import { forgetUnsaved, keepUnsaved, takeUnsaved } from "@/lib/unsaved-essay";
import { compressImage, uploadImage } from "@/lib/upload-image";
import { ArticleImage, CAPTION_MAX, type ImageSize } from "@/components/article-image";
import { frame } from "@/components/page-frame";
import { ShareDraft } from "@/components/share-draft";
import { VideoPreview } from "@/components/video-preview";
import { AppHeader, type Me } from "@/components/app-header";
import { fieldClass } from "@/components/ui/input";

export type ArticleEditorInitial = {
  id: string | null;
  title: string;
  subtitle: string;
  html: string;
  coverId: string | null;
  published: boolean;
  /** the published article's address (/a/{slug}) */
  slug: string | null;
};

type Status =
  | { kind: "idle" }
  | { kind: "saving" }
  | { kind: "saved"; at: Date }
  | { kind: "needs-title" }
  /** the page had to load again, and brought her text along */
  | { kind: "restored" }
  | { kind: "error"; message: string };

const ERRORS: Record<string, string> = {
  "no-title": "Add a title first.",
  "no-body": "Write something before publishing.",
  "no-rest": "Nothing comes after the supporters’ line. Move it up in the essay, or pick Everyone.",
  "too-long": "This is longer than Publik can store in one article.",
  "bad-cover": "That cover image couldn't be used. Try another.",
  "not-found": "This article no longer exists.",
  "not-article": "This isn't an article.",
  published: "This article is already published. Reload to edit it.",
  "bad-time": "Pick a time from now up to a year ahead.",
  unreachable: "Couldn't reach Publik. Your text is still here; it will try again as you write.",
};

const AUTOSAVE_MS = 1500;


/**
 * The /write editor: cover, title, subtitle and a visual body (Tiptap).
 * Drafts save themselves; publishing asks once, then sends it to her
 * followers. A published article saves only on "Update" (each save is a
 * fediverse Update, so no autosave there).
 */
export function ArticleEditor({
  initial,
  defaultAudience = "private",
  handle,
  me,
  email = null,
  schedule: initialSchedule = null,
  drafts = 0,
  supporters = null,
  picks = null,
  choices,
  newsletter = false,
  shared = false,
}: {
  initial: ArticleEditorInitial;
  /** her address and name/avatar, for the running head */
  handle: string;
  me: Me;
  /** who the essay goes to unless she changes it; for a published one, who sees it now */
  defaultAudience?: EssayAudience;
  /** essays by email: who would get it and what's left; null when it's off */
  email?: EmailChoice | null;
  /** the day and time this draft is set to publish */
  schedule?: { at: string; email: boolean; problem: string | null } | null;
  /** how many drafts she has: the way to them, in the top bar */
  drafts?: number;
  /** whether an essay can be for supporters: "test" = only she can pay so far, null = support is off */
  supporters?: "live" | "test" | "moved" | null;
  /** posts and links that come after it (lib/picks); null = none yet */
  picks?: Picks | null;
  /** what stands ready to be added to them (lib/pick-posts) */
  choices: Choice[];
  /** started as a newsletter: the picks are open from the start, and the text is a few words over them */
  newsletter?: boolean;
  /** a draft somebody has the link to */
  shared?: boolean;
}) {
  const router = useRouter();
  const [id, setId] = useState(initial.id);
  const [title, setTitle] = useState(initial.title);
  const [audience, setAudience] = useState<EssayAudience>(defaultAudience);
  const [subtitle, setSubtitle] = useState(initial.subtitle);
  const [html, setHtml] = useState(initial.html);
  const [coverId, setCoverId] = useState(initial.coverId);
  const [coverBusy, setCoverBusy] = useState(false);
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  // a published essay: who sees it as last saved, and the question before that changes
  const [savedAudience, setSavedAudience] = useState<EssayAudience>(defaultAudience);
  const audienceChanged = initial.published && audience !== savedAudience;
  const [confirming, setConfirming] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [schedule, setSchedule] = useState(initialSchedule);
  const [publishError, setPublishError] = useState<string | null>(null);
  const subtitleRef = useRef<HTMLTextAreaElement>(null);
  const coverInput = useRef<HTMLInputElement>(null);

  // what the server last stored; "dirty" = the page differs from it
  const snapshot = (s: { title: string; subtitle: string; html: string; coverId: string | null }) =>
    JSON.stringify([s.title.trim(), s.subtitle.trim(), s.html, s.coverId]);
  const [savedSnap, setSavedSnap] = useState(() => snapshot(initial));
  const current = { id, title, subtitle, html, coverId, audience };
  const dirty = snapshot(current) !== savedSnap;
  // the newest values, for saves that run after a delay
  const latest = useRef(current);
  useEffect(() => {
    latest.current = { id, title, subtitle, html, coverId, audience };
  });
  const inFlight = useRef<Promise<unknown> | null>(null);
  const [picking, setPicking] = useState(newsletter || picks != null);
  const [links, setLinks] = useState(picks?.items.filter((i) => i.kind === "link").length ?? 0);
  const [picksUnsaved, setPicksUnsaved] = useState(false);
  const savePicks = useRef<SavePicks | null>(null);

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3] },
        link: { openOnClick: false, autolink: true, defaultProtocol: "https" },
        // the footnotes stay last: no empty paragraph after them
        trailingNode: { notAfter: ["footnotes"] },
      }),
      ArticleImage.configure({ inline: false }),
      PullQuote,
      SupportersLine,
      Footnotes,
      VideoPreview,
      Placeholder.configure({ placeholder: newsletter ? "A few words first, if you like…" : "Tell your story…" }),
    ],
    content: footnotesForEditor(initial.html),
    editorProps: {
      attributes: { class: "article-body tiptap", "aria-label": "Essay text" },
      transformPastedHTML: footnotesForEditor,
      handlePaste: (_view, event) => insertImageFiles(event.clipboardData?.files),
      handleDrop: (_view, event, _slice, moved) => !moved && insertImageFiles((event as DragEvent).dataTransfer?.files),
    },
    // the stored HTML and the editor's own serialization differ in form
    // (<img … /> vs <img …>), so "unsaved" is measured against the editor's
    // version of what was loaded, not the raw string
    onCreate: ({ editor }) => {
      const loaded = editor.isEmpty ? "" : editor.getHTML();
      setHtml(loaded);
      setSavedSnap(snapshot({ ...initial, html: loaded }));
      // what the page kept when it had to load again in the middle of a save
      const kept = takeUnsaved(initial.id);
      if (!kept) return;
      setTitle(kept.title);
      setSubtitle(kept.subtitle);
      setCoverId(kept.coverId);
      if (kept.audience) setAudience(kept.audience);
      editor.commands.setContent(kept.html);
      // a draft saves itself in a moment; a published essay waits for her
      if (initial.published) setStatus({ kind: "restored" });
    },
    // selecting an image sends an update that changes nothing: not an edit
    onUpdate: ({ editor, transaction }) => {
      if (!transaction.docChanged) return;
      setHtml(editor.isEmpty ? "" : editor.getHTML());
    },
  });

  /** For supporters: the essay needs a line where its opening ends. */
  function chooseAudience(next: EssayAudience) {
    setAudience(next);
    if (next === "supporters" && editor && !hasLine(editor)) drawLine(editor, "opening");
  }

  // images pasted or dropped into the text: upload, then insert
  const editorRef = useRef<Editor | null>(null);
  useEffect(() => {
    editorRef.current = editor;
  }, [editor]);
  function insertImageFiles(files: ArrayLike<File> | null | undefined): boolean {
    const images = Array.from(files ?? []).filter((f) => f.type.startsWith("image/"));
    if (images.length === 0) return false;
    void (async () => {
      for (const file of images) {
        let problem = `Couldn't upload ${file.name}.`;
        const mediaId = await uploadImage(await compressImage(file, 1600), file.name).catch((e: Error) => {
          problem = e.message;
          return null;
        });
        if (!mediaId) {
          setStatus({ kind: "error", message: problem });
          continue;
        }
        editorRef.current?.chain().focus().setImage({ src: `/api/media/${mediaId}`, alt: "" }).run();
      }
    })();
    return true;
  }

  // what she had begun in the post box: her words open the essay, her photos follow
  const handedFrom = useRef<Box | null>(null);
  useEffect(() => {
    if (!editor || initial.id) return;
    const begun = takeHanded();
    if (!begun) return;
    handedFrom.current = begun.from;
    const paragraphs = begun.text.trim().split(/\n{2,}/).filter(Boolean);
    editor.commands.insertContent(
      paragraphs.map((p) => ({
        type: "paragraph",
        content: p.split("\n").flatMap((line, i) => [...(i > 0 ? [{ type: "hardBreak" }] : []), ...(line ? [{ type: "text", text: line }] : [])]),
      })),
    );
    insertImageFiles(begun.files);
    // once, when the editor is there
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editor]);

  /** It's on the server: the post box needn't keep its copy. */
  const letGo = () => {
    if (handedFrom.current) handedUsed(handedFrom.current);
    handedFrom.current = null;
    forgetUnsaved();
  };

  /**
   * A save that throws becomes a normal failure. Two of them end this page:
   * Publik was updated since it was opened (every save would fail from here
   * on, so the page loads again), or she has been signed out (Next is on its
   * way to /login). Her text is kept in this tab and is back when the essay
   * opens again.
   */
  const leaving = useRef(false);
  const settle = useCallback(async <T,>(job: Promise<T>): Promise<T | { ok: false; error: "unreachable" }> => {
    try {
      return await job;
    } catch (error) {
      console.error("[write]", error);
      const { id, title, subtitle, html, coverId, audience } = latest.current;
      // when it can't be kept (a full or blocked store) the page stays, with the text on it
      if (keepUnsaved({ id, title, subtitle, html, coverId, audience })) {
        leaving.current = true;
        if (!reloadIfStale(error)) leaving.current = false;
      }
      return { ok: false, error: "unreachable" };
    }
  }, []);

  /** Save a draft now (autosave and before publishing). */
  const saveDraft = useCallback(async (): Promise<string | null> => {
    const s = latest.current;
    // a newsletter is put together before it has a name
    if (newsletter && !s.title.trim()) setTitle((s.title = "This week"));
    if (!s.title.trim()) {
      setStatus({ kind: "needs-title" });
      return null;
    }
    const before = snapshot(s);
    setStatus({ kind: "saving" });
    const job = saveArticleDraftAction({ newsletter, id: s.id, title: s.title, subtitle: s.subtitle, html: s.html, coverId: s.coverId });
    inFlight.current = job;
    const r = await settle(job).finally(() => {
      inFlight.current = null;
    });
    if (!r.ok) {
      setStatus({ kind: "error", message: ERRORS[r.error] ?? "Couldn't save." });
      return null;
    }
    setSavedSnap(before);
    letGo();
    if (!s.id) {
      setId(r.id);
      // the address bar now points at this draft, so a reload keeps it
      window.history.replaceState(null, "", `/write/${r.id}`);
    }
    setStatus({ kind: "saved", at: new Date() });
    return r.id;
  }, [settle, newsletter]);

  /** For the links: they are kept with the essay, so it has to be saved once. */
  async function essayId(): Promise<string | null> {
    if (inFlight.current) await inFlight.current.catch(() => {});
    return latest.current.id ?? saveDraft();
  }

  // drafts autosave a moment after the last change
  useEffect(() => {
    if (initial.published || !dirty) return;
    const t = setTimeout(() => {
      if (inFlight.current) return; // the next change schedules another
      void saveDraft();
    }, AUTOSAVE_MS);
    return () => clearTimeout(t);
  }, [title, subtitle, html, coverId, dirty, status.kind, initial.published, saveDraft]);

  // leaving with unsaved changes asks first
  useEffect(() => {
    if (!dirty && !audienceChanged && !picksUnsaved) return;
    const warn = (e: BeforeUnloadEvent) => {
      if (!leaving.current) e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty, audienceChanged, picksUnsaved]);

  /** the draft and its picks as they are now; its id, or null when that failed */
  const saveAll = async () => {
    if (savePicks.current && !(await savePicks.current())) return null;
    if (inFlight.current) await inFlight.current.catch(() => {});
    return saveDraft();
  };

  const input = (): ArticleSave => ({ newsletter, id, title, subtitle, html, coverId });

  /** The publish dialog's answer: now, or at a day and time. */
  async function publish(choice: PublishChoice) {
    setPublishing(true);
    setPublishError(null);
    if (inFlight.current) await inFlight.current.catch(() => {});
    // the links go with it, so they are saved first
    if (savePicks.current && !(await savePicks.current())) {
      setPublishing(false);
      return setPublishError("The links couldn’t be saved. Try again.");
    }
    const sent = latest.current;
    const draft = { ...input(), id: sent.id };
    if (choice.at) {
      const r = await settle(scheduleArticleAction(draft, choice.at, audience, choice.email));
      setPublishing(false);
      if (!r.ok) return setPublishError(ERRORS[r.error] ?? "Couldn't schedule it.");
      letGo();
      setSavedSnap(snapshot(sent));
      setSchedule({ at: r.at, email: choice.email, problem: null });
      setConfirming(false);
      if (!sent.id) {
        setId(r.id);
        window.history.replaceState(null, "", `/write/${r.id}`);
      }
      setStatus({ kind: "saved", at: new Date() });
      return;
    }
    const r = await settle(publishArticleAction(draft, audience, choice.email));
    setPublishing(false);
    if (!r.ok) return setPublishError(ERRORS[r.error] ?? "Couldn't publish.");
    letGo();
    setConfirming(false);
    setSavedSnap(snapshot(latest.current));
    router.push(`/a/${r.slug}`);
  }

  async function unschedule() {
    if (!latest.current.id) return;
    setPublishing(true);
    const failed = await unscheduleArticleAction(latest.current.id).then(
      () => false,
      () => true,
    );
    setPublishing(false);
    if (failed) return setPublishError(ERRORS.unreachable);
    setSchedule(null);
    setConfirming(false);
  }

  async function update() {
    if (!id) return;
    setConfirming(false);
    setStatus({ kind: "saving" });
    if (savePicks.current && !(await savePicks.current())) return setStatus({ kind: "error", message: "The posts and links couldn’t be saved. Try Update again." });
    const sent = latest.current;
    const r = await settle(updateArticleAction({ ...input(), id }, audienceChanged ? audience : undefined));
    if (!r.ok) {
      // nothing saves by itself here, so the draft's "will try again" would be a promise nobody keeps
      const message = r.error === "unreachable" ? "Couldn't reach Publik. Your text is still here; try Update again in a moment." : (ERRORS[r.error] ?? "Couldn't save.");
      return setStatus({ kind: "error", message });
    }
    forgetUnsaved();
    setSavedSnap(snapshot(sent));
    setSavedAudience(audience);
    if (r.id !== id) {
      // followers only from now on: a new copy with a new id, so this editor's
      // address is gone. The essay's own stays (and shows a failed delivery).
      router.replace(`/a/${r.slug}`);
      return;
    }
    setStatus(
      r.delivered
        ? { kind: "saved", at: new Date() }
        : { kind: "error", message: "Saved here, but the update didn't reach your followers' apps. Try Update again." },
    );
  }

  async function pickCover(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith("image/")) return setStatus({ kind: "error", message: "Covers are images." });
    setCoverBusy(true);
    let problem = "Couldn't upload the cover.";
    const mediaId = await uploadImage(await compressImage(file, 1600), file.name).catch((e: Error) => {
      problem = e.message;
      return null;
    });
    setCoverBusy(false);
    if (!mediaId) return setStatus({ kind: "error", message: problem });
    setCoverId(mediaId);
  }

  const words = withoutFootnoteMarks(html).replace(/<[^>]+>/g, " ").split(/\s+/).filter(Boolean).length;
  const statusText =
    status.kind === "saving"
      ? "Saving…"
      : status.kind === "needs-title"
        ? "Add a title to save the draft"
        : status.kind === "error"
          ? status.message
          : status.kind === "restored" && dirty
          ? "Your changes are back. Press Update to save them."
          : initial.published
            ? dirty || audienceChanged || picksUnsaved
              ? "Unsaved changes"
              : status.kind === "saved"
                ? `Updated ${time(status.at)}`
                : "Published"
            : schedule?.problem
              ? "Not published: it needs a title and text"
            : schedule && !dirty
              ? "Scheduled"
            : status.kind === "saved" && !dirty
              ? `Draft saved ${time(status.at)}`
              : id
                ? dirty
                  ? "Draft · editing"
                  : "Draft"
                : "New draft";

  return (
    <div className="min-h-screen overflow-x-clip pb-32">
      {/* the shared running head in focus mode: the folio carries the save
          status and word count, Publish stays at full strength */}
      <AppHeader
        handle={handle}
        me={me}
        authed
        tabs={false}
        dim
        back={initial.published && initial.slug ? `/a/${initial.slug}` : "/"}
        folio={{
          section: (
            <span role="status" className={status.kind === "error" ? "text-destructive" : undefined}>
              {statusText}
            </span>
          ),
          detail: words > 0 ? `${words.toLocaleString("en-GB")} ${words === 1 ? "word" : "words"}` : undefined,
        }}
        action={
          <span className="flex items-center gap-2">
            {initial.published ? (
              <>
                <Link
                  href={`/a/${initial.slug}`}
                  className="hidden h-9 items-center rounded-lg px-3 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground sm:flex"
                >
                  View
                </Link>
                {supporters || savedAudience === "supporters" || audience === "supporters" ? (
                  <EssayAudienceToggle
                    value={audience}
                    onChange={(next) => {
                      chooseAudience(next);
                      setConfirming(false);
                    }}
                    disabled={status.kind === "saving"}
                  />
                ) : (
                  <AudienceToggle
                    value={audience}
                    onChange={(next) => {
                      setAudience(next);
                      setConfirming(false);
                    }}
                    disabled={status.kind === "saving"}
                  />
                )}
                <Button
                  disabled={(!dirty && !audienceChanged && !picksUnsaved) || status.kind === "saving"}
                  onClick={() => (audienceChanged ? setConfirming(true) : void update())}
                >
                  Update
                </Button>
              </>
            ) : (
              <>
                {drafts > 0 && (
                  <Link
                    href="/manage/essays"
                    title="Drafts"
                    onClick={() => void (id && dirty && saveDraft())}
                    className={buttonVariants({ variant: "ghost", className: "max-sm:w-[38px] max-sm:px-0" })}
                  >
                    {/* on a phone the words would push the save status away */}
                    <Files aria-hidden className="sm:hidden" strokeWidth={1.6} />
                    <span className="max-sm:sr-only">Drafts</span>
                    <span className="text-muted-foreground tabular-nums max-sm:sr-only">{drafts}</span>
                  </Link>
                )}
                {title.trim() && (html || links > 0) && <ShareDraft shared={shared} onSave={saveAll} className="max-sm:hidden" />}
                <Button
                  variant={schedule ? "secondary" : "default"}
                  disabled={!title.trim() || (!html && links === 0) || coverBusy}
                  onClick={() => {
                    setPublishError(null);
                    setConfirming(true);
                  }}
                >
                  {schedule ? <ScheduledLabel at={schedule.at} /> : "Publish"}
                </Button>
              </>
            )}
          </span>
        }
      />

      {confirming && !initial.published && (
        <PublishDialog
          audience={audience}
          onAudience={chooseAudience}
          supporters={supporters}
          email={email}
          schedule={schedule}
          busy={publishing}
          error={publishError}
          onClose={() => setConfirming(false)}
          onPublish={(choice) => void publish(choice)}
          onUnschedule={() => void unschedule()}
          onSave={saveAll}
        />
      )}

      {confirming && audienceChanged && initial.published && (
        <div className={`${frame} pt-4`}>
          <div role="group" aria-label="Change who sees this essay" className="flex flex-col gap-3 rounded-2xl border px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
            <p className="max-w-[620px] text-sm text-ink-2">
              <span className="block font-medium text-foreground">
                {audience === "private"
                  ? "Show this essay to followers only?"
                  : audience === "supporters"
                    ? "Keep the rest of this essay for supporters?"
                    : "Show this essay to everyone?"}
              </span>
              {audience === "supporters"
                ? "Everyone sees the opening, down to the line in the essay. Other servers are asked to replace the copies they have. Emails already sent, copies people saved, and servers that ignore the request can't be taken back."
                : audience === "private"
                ? "It leaves your website and RSS, and other servers are asked to delete their copies. Your followers get a new one, without the likes, reposts and replies so far. Copies people saved, or servers that ignore the request, can't be taken back."
                : "It appears on your website and in RSS, and anyone with the link can read it. Some apps, like Mastodon, still won't let followers repost the copy they already have."}
            </p>
            <span className="flex shrink-0 items-center gap-2">
              <Button
                variant="ghost"
                onClick={() => {
                  setAudience(savedAudience);
                  setConfirming(false);
                }}
              >
                Cancel
              </Button>
              <Button autoFocus onClick={update}>
                {audience === "private" ? "Show to followers" : audience === "supporters" ? "For supporters" : "Show to everyone"}
              </Button>
            </span>
          </div>
        </div>
      )}

      {/* Laid out like the published essay (app/a/[slug]): kicker, title and
          subtitle on the frame over the byline's ink rule, the cover at frame
          width with the app's rounded corners, the text in the 640 column. */}
      <main>
        <input
          ref={coverInput}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            void pickCover(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        <div className={`${frame} pt-7 sm:pt-[60px]`}>
          <p className="font-mono text-[11px] font-medium tracking-[0.06em] text-highlight uppercase">
            {newsletter ? "Newsletter" : "Essay"} · {initial.published ? "Published" : "Draft"}
          </p>
          <textarea
            value={title}
            onChange={(e) => setTitle(e.target.value.replace(/\n/g, " "))}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                subtitleRef.current?.focus();
              }
            }}
            rows={1}
            maxLength={200}
            placeholder="Title"
            aria-label="Title"
            className="essay-title mt-2.5 field-sizing-content block w-full max-w-[920px] resize-none bg-transparent font-serif text-[44px] leading-[1.02] tracking-[-0.025em] text-balance outline-none placeholder:text-muted-foreground/50 sm:mt-4 sm:text-[64px] sm:leading-[1] sm:tracking-[-0.03em] lg:text-[84px] lg:leading-[0.98]"
          />
          <textarea
            ref={subtitleRef}
            value={subtitle}
            onChange={(e) => setSubtitle(e.target.value.replace(/\n/g, " "))}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                editor?.commands.focus("start");
              }
            }}
            rows={1}
            maxLength={300}
            placeholder="Add a subtitle…"
            aria-label="Subtitle"
            className="mt-3.5 field-sizing-content block w-full max-w-[640px] resize-none bg-transparent font-serif text-[19px] leading-[1.4] text-ink-2 outline-none [font-variation-settings:'opsz'_20] placeholder:text-muted-foreground/50 sm:mt-5 sm:text-[23px] sm:leading-[1.38]"
          />
          <div className="mt-6 flex items-center justify-between gap-4 border-t border-foreground pt-3 sm:mt-8">
            {coverId ? (
              <span className="font-mono text-[11px] font-medium tracking-[0.06em] text-muted-foreground uppercase">Cover</span>
            ) : (
              <button
                type="button"
                onClick={() => coverInput.current?.click()}
                disabled={coverBusy}
                className="-ml-3 flex h-9 w-fit items-center gap-2 rounded-lg px-3 text-[13.5px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                <ImagePlus className="size-4" />
                {coverBusy ? "Uploading cover…" : "Add a cover image"}
              </button>
            )}
            {/* in the header on a wider screen; on a phone there is no room for it beside the save status */}
            {!initial.published && title.trim() && (html || links > 0) && <ShareDraft shared={shared} onSave={saveAll} className="-mr-3 text-[13.5px] text-muted-foreground sm:hidden" />}
          </div>
        </div>

        {coverId && (
          <figure className="group relative mx-auto mt-3 max-w-[1120px] sm:mt-6 sm:px-7">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/api/media/${coverId}`} alt="Cover" className="aspect-[4/3] w-full bg-muted object-cover sm:aspect-[21/9] sm:rounded-(--r-media)" />
            <div className="absolute right-3 bottom-3 flex gap-2 sm:right-10">
              <button
                type="button"
                onClick={() => coverInput.current?.click()}
                className="h-8 rounded-lg bg-background/90 px-3 text-[13.5px] font-medium shadow backdrop-blur hover:bg-background"
              >
                Replace
              </button>
              <button
                type="button"
                onClick={() => setCoverId(null)}
                aria-label="Remove cover"
                className="flex size-8 items-center justify-center rounded-lg bg-background/90 shadow backdrop-blur hover:bg-background"
              >
                <X className="size-4" />
              </button>
            </div>
          </figure>
        )}

        <div className="mx-auto max-w-(--measure) px-(--gutter) pt-4 [--measure:640px] sm:px-0 sm:pt-8">
          <Toolbar
            editor={editor}
            onImages={insertImageFiles}
            onLine={
              supporters
                ? () => {
                    if (!editor) return;
                    drawLine(editor, "here");
                    setAudience("supporters");
                  }
                : undefined
            }
          />
          <EditorContent editor={editor} className={`mt-4 ${newsletter ? "short" : ""}`} />
          <div className={newsletter ? "mt-6 border-t pt-7" : "mt-12 border-t pt-7"}>
            {picking ? (
              <PicksEditor
                essay={essayId}
                first={picks ?? { heading: newsletter ? "" : PICKS_HEADING, items: [] }}
                choices={choices}
                alone={newsletter}
                autosave={!initial.published}
                everyone={audience === "supporters"}
                saveRef={savePicks}
                onChange={(count, unsaved) => {
                  setLinks(count);
                  setPicksUnsaved(unsaved);
                }}
              />
            ) : (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <Button type="button" variant="secondary" onClick={() => setPicking(true)}>
                  <Plus /> Add posts and links
                </Button>
                <span className="text-[13px] text-muted-foreground">They come last, after the essay and your sign-off.</span>
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}

/** the header button of a scheduled essay; only rendered in the browser's own time after load */
function ScheduledLabel({ at }: { at: string }) {
  const text = useSyncExternalStore(
    () => () => {},
    () => localTime(at),
    () => "Scheduled",
  );
  return (
    <>
      <CalendarClock /> {text}
    </>
  );
}

function time(d: Date): string {
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function Toolbar({ editor, onImages, onLine }: { editor: Editor | null; onImages: (files: FileList | null) => boolean; /** end the opening here; absent when she takes no support */ onLine?: () => void }) {
  const imageInput = useRef<HTMLInputElement>(null);
  const [linking, setLinking] = useState(false);
  const [href, setHref] = useState("");
  const live = useEditorState({
    editor,
    selector: ({ editor: e }) =>
      e
        ? {
            h2: e.isActive("heading", { level: 2 }),
            h3: e.isActive("heading", { level: 3 }),
            bold: e.isActive("bold"),
            italic: e.isActive("italic"),
            underline: e.isActive("underline"),
            strike: e.isActive("strike"),
            link: e.isActive("link"),
            quote: e.isActive("blockquote") && !e.isActive("blockquote", { pull: true }),
            pull: e.isActive("blockquote", { pull: true }),
            bullet: e.isActive("bulletList"),
            ordered: e.isActive("orderedList"),
            code: e.isActive("codeBlock"),
            image: e.isActive("image"),
            alt: (e.getAttributes("image").alt as string | undefined) ?? "",
            caption: (e.getAttributes("image").caption as string | undefined) ?? "",
            size: ((e.getAttributes("image").size as ImageSize | undefined) ?? "normal") as ImageSize,
            line: hasLine(e),
            footnote: canAddFootnote(e),
            canUndo: e.can().undo(),
            canRedo: e.can().redo(),
          }
        : null,
  });
  if (!editor) return <div className="sticky top-14 z-20 sm:top-[60px] mt-6 h-11" />;
  // before the first edit the hook has nothing yet: show the toolbar at rest
  const state = live ?? {
    h2: false, h3: false, bold: false, italic: false, underline: false, strike: false, link: false,
    quote: false, pull: false, bullet: false, ordered: false, code: false, image: false, alt: "", caption: "", size: "normal" as ImageSize,
    line: false, footnote: true, canUndo: false, canRedo: false,
  };
  const c = () => editor.chain().focus();

  const applyLink = () => {
    const raw = href.trim();
    if (!raw) c().extendMarkRange("link").unsetLink().run();
    else {
      const url = /^(https?:|mailto:)/i.test(raw) ? raw : `https://${raw}`;
      if (/^(https?:\/\/[^\s]+|mailto:[^\s]+)$/i.test(url)) c().extendMarkRange("link").setLink({ href: url }).run();
    }
    setLinking(false);
  };

  return (
    <div className="sticky top-14 z-20 sm:top-[60px] -mx-2 mt-6 border-b sm:-mx-6 sm:px-3 bg-background px-1 py-1">
      {/* every tool fits on one line from the width of the text and up */}
      <div className="flex flex-wrap items-center gap-0.5 sm:gap-0">
        <Tool label="Heading" active={state.h2} onClick={() => c().toggleHeading({ level: 2 }).run()} icon={Heading2} />
        <Tool label="Subheading" active={state.h3} onClick={() => c().toggleHeading({ level: 3 }).run()} icon={Heading3} />
        <Sep />
        <Tool label="Bold (⌘B)" active={state.bold} onClick={() => c().toggleBold().run()} icon={Bold} />
        <Tool label="Italic (⌘I)" active={state.italic} onClick={() => c().toggleItalic().run()} icon={Italic} />
        <Tool label="Underline (⌘U)" active={state.underline} onClick={() => c().toggleUnderline().run()} icon={Underline} />
        <Tool label="Strikethrough" active={state.strike} onClick={() => c().toggleStrike().run()} icon={Strikethrough} />
        <Tool
          label="Link"
          active={state.link || linking}
          onClick={() => {
            setHref((editor.getAttributes("link").href as string | undefined) ?? "");
            setLinking((v) => !v);
          }}
          icon={Link2}
        />
        <Tool label="Footnote (⌥⌘F)" disabled={!state.footnote} onClick={() => addFootnote(editor)} icon={Superscript} />
        <Sep />
        <Tool
          label="Quote"
          active={state.quote}
          onClick={() => (state.pull ? c().updateAttributes("blockquote", { pull: false }).run() : c().toggleBlockquote().run())}
          icon={Quote}
        />
        <Tool
          label="Pull quote: a line from this piece, set large"
          active={state.pull}
          onClick={() =>
            state.pull
              ? c().lift("blockquote").run()
              : state.quote
                ? c().updateAttributes("blockquote", { pull: true }).run()
                : c().wrapIn("blockquote", { pull: true }).run()
          }
          icon={TextQuote}
        />
        <Tool label="Bulleted list" active={state.bullet} onClick={() => c().toggleBulletList().run()} icon={List} />
        <Tool label="Numbered list" active={state.ordered} onClick={() => c().toggleOrderedList().run()} icon={ListOrdered} />
        <Tool label="Code block" active={state.code} onClick={() => c().toggleCodeBlock().run()} icon={Code2} />
        <Tool label="Divider" onClick={() => c().setHorizontalRule().run()} icon={Minus} />
        <Tool label="Image" onClick={() => imageInput.current?.click()} icon={ImagePlus} />
        {onLine && <Tool label="The rest is for supporters, from here" active={state.line} onClick={onLine} icon={UserRoundCheck} />}
        <input
          ref={imageInput}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={(e) => {
            onImages(e.target.files);
            e.target.value = "";
          }}
        />
        <span className="ml-auto flex">
          <Tool label="Undo (⌘Z)" disabled={!state.canUndo} onClick={() => c().undo().run()} icon={Undo2} />
          <Tool label="Redo (⇧⌘Z)" disabled={!state.canRedo} onClick={() => c().redo().run()} icon={Redo2} />
        </span>
      </div>

      {linking && (
        <form
          className="flex items-center gap-2 px-1 pt-1 pb-1.5"
          onSubmit={(e) => {
            e.preventDefault();
            applyLink();
          }}
        >
          <input
            autoFocus
            value={href}
            onChange={(e) => setHref(e.target.value)}
            onKeyDown={(e) => e.key === "Escape" && setLinking(false)}
            placeholder="Paste a link, or leave empty to remove it"
            aria-label="Link address"
            className={`${fieldClass} h-8 flex-1 px-3`}
          />
          <Button type="submit" size="sm">
            {href.trim() ? "Apply" : "Remove"}
          </Button>
        </form>
      )}

      {state.image && !linking && (
        <div className="flex flex-col gap-1.5 px-1 pt-1 pb-1.5">
          <div className="flex items-center gap-2">
            <label className="w-[84px] shrink-0 text-[13px] font-medium text-muted-foreground" htmlFor="image-caption">
              Caption
            </label>
            <input
              id="image-caption"
              value={state.caption}
              maxLength={CAPTION_MAX}
              onChange={(e) => editor.chain().updateAttributes("image", { caption: e.target.value }).run()}
              placeholder="Shown under the picture (optional)"
              className={`${fieldClass} h-8 flex-1 px-3`}
            />
            <span role="group" aria-label="Image size" className="flex shrink-0 rounded-full border p-0.5">
              {(
                [
                  ["normal", "Text width"],
                  ["wide", "Wide"],
                  ["full", "Full width"],
                ] as const
              ).map(([size, label]) => (
                <button
                  key={size}
                  type="button"
                  aria-pressed={state.size === size}
                  title={label}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => editor.chain().updateAttributes("image", { size }).run()}
                  className={`h-7 rounded-lg px-2.5 text-[13px] font-medium transition-colors ${
                    state.size === size ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {size === "normal" ? "Text" : size === "wide" ? "Wide" : "Full"}
                </button>
              ))}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <label className="w-[84px] shrink-0 text-[13px] font-medium text-muted-foreground" htmlFor="alt-text">
              Description
            </label>
            <input
              id="alt-text"
              value={state.alt}
              onChange={(e) => editor.chain().updateAttributes("image", { alt: e.target.value }).run()}
              placeholder="What's in the picture, for people who can't see it"
              className={`${fieldClass} h-8 flex-1 px-3`}
            />
          </div>
        </div>
      )}
    </div>
  );
}

function Tool({
  label,
  icon: Icon,
  onClick,
  active = false,
  disabled = false,
}: {
  label: string;
  icon: typeof Bold;
  onClick: () => void;
  active?: boolean;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      // keep the text selection while clicking the toolbar
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={`flex size-9 sm:w-[35px] items-center justify-center rounded-lg transition-colors disabled:opacity-30 ${
        active ? "bg-tile text-highlight" : "text-muted-foreground hover:bg-muted hover:text-foreground"
      }`}
    >
      <Icon className="size-[18px]" />
    </button>
  );
}

function Sep() {
  return <span aria-hidden className="mx-1 h-5 w-px bg-border" />;
}

/** A pull quote is a blockquote marked data-pull="true" (lib/articles keeps only that value). */
const PullQuote = Extension.create({
  name: "pullQuote",
  addGlobalAttributes() {
    return [
      {
        types: ["blockquote"],
        attributes: {
          pull: {
            default: false,
            parseHTML: (el) => el.getAttribute("data-pull") === "true",
            renderHTML: (attrs) => (attrs.pull ? { "data-pull": "true" } : {}),
          },
        },
      },
    ];
  },
});
