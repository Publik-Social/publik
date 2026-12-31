"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal, flushSync } from "react-dom";
import { Mic } from "lucide-react";
import { Beginnings } from "@/components/beginnings";
import { FirstAudience } from "@/components/first-audience";
import { EssayIcon, EventIcon, MediaIcon, StoryMark } from "@/components/icons";
import { LinkCardView } from "@/components/link-card";
import { QuoteCardView } from "@/components/quote-card";
import { PostChoices } from "@/components/post-choices";
import { PostMediaView } from "@/components/post-media";
import type { PostToGroup } from "@/components/post-to-picker";
import { Button } from "@/components/ui/button";
import type { Found } from "@/lib/found";
import type { FirstPost } from "@/lib/first-post";
import { DRAFT_KEY, handOver, onHandedUsed, takeKept, type Box } from "@/lib/handed-post";
import { linkIn, type LinkCard } from "@/lib/link-card";
import { quotedName, type QuoteCard } from "@/lib/quote-card";
import type { MayQuote } from "@/lib/quotes";
import type { ComposerPodcast } from "@/lib/podcast";
import type { Visibility } from "@/lib/privacy";
import { usePostMedia } from "@/lib/use-post-media";
import { useSendPost } from "@/lib/use-send-post";

const EpisodeComposer = dynamic(() => import("@/app/compose/episode-composer").then((m) => m.EpisodeComposer), { ssr: false });

const LIMIT = 500;
/** words that didn't get out before the page had to reload for an update */
const unsentKey = (box: Box) => `publik:unsent:${box}`;

const linkCard = async (url: string): Promise<LinkCard | null> => {
  const answer = await fetch(`/api/link-card?u=${encodeURIComponent(url)}`);
  return answer.ok ? answer.json() : null;
};
const MEDIA_FILES = "image/*,video/mp4,video/webm,video/quicktime,video/*";
const SOUND_FILES = ".mp3,.m4a,audio/mpeg,audio/mp4,audio/x-m4a";

/**
 * The one place a post begins: the same box in
 * the feed, on her own page and in the window behind the pen. One line until
 * she clicks in; then who sees it, her words, and the row of icons, always in
 * the same order: photo or video, podcast, story, essay, event. Photos and a video
 * land in the box, a sound file makes it an episode, and a story, an essay
 * or an event opens its own editor with what she had begun.
 */
export function PostBox({
  box,
  defaultAudience = "private",
  defaultLanguage = null,
  myLanguages = [],
  drafts = 0,
  followers = 0,
  groups = [],
  first,
  podcast,
  overlay = false,
  asking = false,
  initialGroup = "",
  share = null,
  quoting = null,
}: {
  /** where it stands; "full" is the window behind the pen, always open and with a Cancel */
  box: Box;
  /** who a new post goes to unless she changes it */
  defaultAudience?: Visibility;
  /** the language a new post starts in (her last one) */
  defaultLanguage?: string | null;
  /** her reading languages: top of the language list */
  myLanguages?: string[];
  /** unfinished essay drafts, said on the essay icon */
  drafts?: number;
  /** how many people a followers-only post reaches */
  followers?: number;
  /** groups she runs or joined: the audience panel lists them */
  groups?: PostToGroup[];
  /** nothing posted yet: ways to begin, and what to ask before the first one goes out */
  first?: FirstPost;
  /** her show, for when she picks an audio file */
  podcast: ComposerPodcast;
  /** the window opened over a page: Cancel goes back instead of home */
  overlay?: boolean;
  /** a question for her listeners: an ordinary note whose replies she can keep for an episode */
  asking?: boolean;
  /** "Write in the group" from her Groups tab: that group, already picked */
  initialGroup?: string;
  /** something she passes on: it stands under her words, and goes with them */
  share?: LinkCard | null;
  /** someone's post she reposts with a comment, and what its writer says about that; when it can't be quoted `share` is its link */
  quoting?: { card: QuoteCard; may: MayQuote } | null;
}) {
  const full = box === "full";
  const feed = box === "feed";
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const areaRef = useRef<HTMLTextAreaElement>(null);
  const mediaInput = useRef<HTMLInputElement>(null);
  const soundInput = useRef<HTMLInputElement>(null);
  const media = usePostMedia();
  const [body, setBody] = useState("");
  const [sound, setSound] = useState<File | null>(null);
  const [audience, setAudience] = useState<Visibility>(defaultAudience);
  const [toGroup, setToGroup] = useState(groups.some((g) => g.actorUri === initialGroup) ? initialGroup : "");
  const [language, setLanguage] = useState<string | null>(defaultLanguage);
  const [focused, setFocused] = useState(false);
  /** she picked an audience or a language for this post: the box stays open, so it shows */
  const [changed, setChanged] = useState(false);
  const [choosing, setChoosing] = useState(false);
  /** the questions before a first post: who can see it, or only who can help people find it */
  const [askWho, setAskWho] = useState<"audience" | "found" | null>(null);
  const [found, setFound] = useState<Found | null>(null);
  /** a sheet about the photos is open */
  const [aboutPhotos, setAboutPhotos] = useState<{ describe: string } | "missing" | null>(null);
  // she answered the question, or already picked an audience for this post herself
  const [answered, setAnswered] = useState(false);
  const chose = useRef(false);
  const undescribed = useRef(false);
  const [dragging, setDragging] = useState(false);
  // she just posted from the feed: the action comes back to /?posted=1
  const sent = useSearchParams()?.get("posted") === "1" && feed;
  const [posted, setPosted] = useState(sent);
  const [shared, setShared] = useState(share);
  /** the card for a link she wrote or pasted */
  const [linked, setLinked] = useState<LinkCard | null>(null);
  const mayBeQuoted = quoting?.may === "yes" || quoting?.may === "ask";
  const [quote, setQuote] = useState(mayBeQuoted ? quoting : null);
  /** something of someone else's stands under her words */
  const passing = shared !== null || quote !== null;
  const link = passing || media.any ? null : linkIn(body);
  // the words for something she shares are for that alone: her unfinished text waits where it was
  const keepsDraft = full && !share && !quoting;

  const open = full || focused || body.length > 0 || media.any || choosing || changed;
  const ready = media.ready && (body.trim().length > 0 || media.any || shared !== null) && (!quote || body.trim().length > 0) && body.length <= LIMIT;

  // "Posted." is said once: a reload or a shared address shouldn't repeat it
  useEffect(() => {
    if (sent) window.history.replaceState(null, "", "/");
  }, [sent]);

  // Once she has touched the open box it stays open until she taps somewhere
  // else. Going by focus alone closed it under her finger: Safari doesn't
  // focus a button when it's tapped, an iPhone lets go of the text before
  // the tap counts, and the photo picker takes the focus with it.
  const held = useRef(false);
  useEffect(() => {
    const onPress = (e: PointerEvent) => {
      if (!held.current || formRef.current?.contains(e.target as Node | null)) return;
      held.current = false;
      setFocused(false);
    };
    document.addEventListener("pointerdown", onPress, true);
    return () => document.removeEventListener("pointerdown", onPress, true);
  }, []);

  // back from a story or an essay she didn't finish: what was here. The
  // window keeps its text on this device too, until it's posted.
  useEffect(() => {
    const begun = takeKept(box);
    const text = begun?.text || (keepsDraft ? localStorage.getItem(DRAFT_KEY) : sessionStorage.getItem(unsentKey(box)));
    if (!keepsDraft) sessionStorage.removeItem(unsentKey(box));
    // read after mount: SSR must match the first paint
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (text) setBody(text);
    if (begun) media.add(begun.files);
    if (full) areaRef.current?.focus();
    // once, when the box is there
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!keepsDraft) return;
    if (body) localStorage.setItem(DRAFT_KEY, body);
    else localStorage.removeItem(DRAFT_KEY);
  }, [keepsDraft, body]);

  // the shared piece as its own page shows it, once that has answered
  useEffect(() => {
    if (!share) return;
    let gone = false;
    linkCard(share.url)
      .then((card) => !gone && card && setShared((now) => now && { ...card, image: card.image ?? now.image }))
      .catch(() => undefined);
    return () => {
      gone = true;
    };
  }, [share]);
  // a link of her own: looked up when she has stopped typing for a moment
  useEffect(() => {
    if (!link) return;
    let gone = false;
    const wait = setTimeout(() => {
      linkCard(link)
        .then((card) => !gone && setLinked(card))
        .catch(() => undefined);
    }, 700);
    return () => {
      gone = true;
      clearTimeout(wait);
    };
  }, [link]);

  // the story went out, or the essay is saved: this copy has done its work
  const empty = (went: boolean) => {
    setBody("");
    media.clear(went);
    // what she picked was for that post; the language stays, as the last one used
    if (!answered) setAudience(defaultAudience);
    setToGroup("");
    // saved with that post
    setFound(null);
    setChanged(false);
    // done: small again
    held.current = false;
    setFocused(false);
    undescribed.current = false;
  };
  const emptyNow = useRef(empty);
  useEffect(() => {
    emptyNow.current = empty;
  });
  useEffect(() => onHandedUsed(box, () => emptyNow.current(false)), [box]);

  const { send, sending, failed, clearFailed } = useSendPost({
    onSent: () => {
      // she may have left the window meanwhile: the draft is what would come back
      if (keepsDraft) localStorage.removeItem(DRAFT_KEY);
      if (full) return;
      empty(true);
      setPosted(feed);
    },
    onStale: () => {
      if (!keepsDraft && body) sessionStorage.setItem(unsentKey(box), body);
    },
  });

  const close = useCallback(() => {
    if (overlay) router.back();
    else router.push("/");
  }, [overlay, router]);
  const busy = sending || choosing || askWho !== null || aboutPhotos !== null || sound !== null || media.trimming !== null;
  useEffect(() => {
    if (!overlay || busy) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [overlay, busy, close]);

  const addFiles = (files: File[]) => {
    if (files.length === 0) return;
    setPosted(false);
    const audio = files.find((f) => f.type.startsWith("audio/"));
    if (!audio) media.add(files);
    else if (media.any) media.setError("An episode is a post of its own. Remove the photos or video first.");
    else setSound(audio);
  };

  const submit = () => {
    if (!ready || sending) return;
    if (media.missingAlt > 0 && !undescribed.current) return setAboutPhotos("missing");
    if (first?.ask && !toGroup && !answered && !chose.current) return setAskWho("audience");
    if (first?.found && !found && !toGroup && audience === "public") return setAskWho("found");
    formRef.current?.requestSubmit();
  };

  if (sound) {
    const episode = (
      <EpisodeComposer
        key={`${sound.name}-${sound.size}`}
        file={sound}
        onFile={setSound}
        onCancel={() => setSound(null)}
        notes={body}
        onPublished={() => {
          if (full) localStorage.removeItem(DRAFT_KEY);
        }}
        podcast={podcast}
        defaultLanguage={defaultLanguage}
        myLanguages={myLanguages}
      />
    );
    return full ? episode : <div className="overflow-hidden rounded-(--r-panel) border bg-card">{episode}</div>;
  }

  const tools = (
    <div className="flex shrink-0 items-center gap-1">
      <Tool label="Photo or video" onClick={() => mediaInput.current?.click()} disabled={media.full}>
        <MediaIcon className="size-[19px]" />
      </Tool>
      <Tool label="Podcast episode" onClick={() => soundInput.current?.click()} disabled={media.any}>
        <Mic className="size-[18px]" strokeWidth={1.6} />
      </Tool>
      <span className="mx-1 h-[22px] w-px bg-border" aria-hidden />
      <Link href="/compose?kind=story" onClick={() => handOver(box, { text: body, files: media.files })} className={editorLink} aria-label="Story" title="Story: full screen, gone in 24 hours">
        <StoryMark className="size-[19px]" />
      </Link>
      <Link
        href="/write"
        onClick={() => handOver(box, { text: body, files: media.files })}
        className={editorLink}
        aria-label={drafts > 0 ? `Essay, ${drafts} draft${drafts === 1 ? "" : "s"} waiting` : "Essay"}
        title={drafts > 0 ? `Essay · ${drafts} draft${drafts === 1 ? "" : "s"} waiting` : "Essay"}
      >
        <EssayIcon className="size-[18px]" />
      </Link>
      <Link href="/events/new" onClick={() => handOver(box, { text: body, files: media.files })} className={editorLink} aria-label="Event" title="Event: a date and a place">
        <EventIcon className="size-[19px]" />
      </Link>
    </div>
  );

  const inside = (
    <>
      {open && (
        <PostChoices
          audience={audience}
          onAudience={(next) => {
            chose.current = true;
            setChanged(true);
            setAudience(next);
          }}
          followers={followers}
          groups={groups}
          toGroup={toGroup}
          onGroup={(next) => {
            setChanged(true);
            setToGroup(next);
          }}
          language={language}
          onLanguage={(next) => {
            setChanged(true);
            setLanguage(next);
          }}
          myLanguages={myLanguages}
          open={choosing}
          onOpen={(next) => {
            setChoosing(next);
            // the keyboard would cover the panel
            if (next) return areaRef.current?.blur();
            // back to writing, with the box still open
            setFocused(true);
            areaRef.current?.focus();
          }}
        />
      )}
      <div className="flex items-center gap-3">
        <textarea
          ref={areaRef}
          name="body"
          value={body}
          rows={1}
          placeholder={quote ? "Say something about it" : media.any || shared ? "Say something about it (optional)" : asking ? "What do you want to ask your listeners?" : "Write a post"}
          aria-label="Write a post"
          onClick={() => setFocused(true)}
          className={`field-sizing-content w-full min-w-0 resize-none bg-transparent py-1.5 font-serif outline-none placeholder:text-muted-foreground placeholder:italic ${
            full ? "text-[21px] leading-[1.38] sm:text-[23px]" : "text-[18px] leading-[26px] sm:text-[20px]"
          } ${!open || media.any || passing ? "min-h-0" : full ? "min-h-[120px]" : "min-h-[76px]"}`}
          onChange={(e) => {
            setBody(e.target.value);
            setPosted(false);
            clearFailed();
          }}
          onKeyDown={(e) => {
            if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
              e.preventDefault();
              submit();
            }
          }}
        />
        {!open && tools}
      </div>
      {quote ? (
        <>
          <QuoteCardView card={quote.card} preview onRemove={() => setQuote(null)} className="mt-2" />
          {quote.may === "ask" && <p className="mt-2 text-[13.5px] text-muted-foreground">{quotedName(quote.card.author)} decides who may quote them. Until they say yes, your post has a link to theirs.</p>}
        </>
      ) : shared ? (
        <>
          <LinkCardView card={shared} preview onRemove={() => setShared(null)} className="mt-2" />
          {quoting && (
            <p className="mt-2 text-[13.5px] text-muted-foreground">
              {quoting.may === "no" ? `${quotedName(quoting.card.author)} doesn’t let others quote this post` : `${quotedName(quoting.card.author)}’s server doesn’t say whether you may quote them`}, so your post goes out with a link to theirs.
            </p>
          )}
        </>
      ) : (
        linked && linked.url === link && <LinkCardView card={linked} preview className="mt-2" />
      )}
      <PostMediaView
        media={media}
        about={aboutPhotos}
        onAbout={setAboutPhotos}
        onPostAnyway={() => {
          undescribed.current = true;
          submit();
        }}
      />
      {media.error && (
        <p role="alert" className="mt-3 text-[13.5px] font-medium text-destructive">
          {media.error}
        </p>
      )}
      {failed && (
        <p role="alert" className="mt-3 text-[13.5px] font-medium text-destructive">
          That didn&rsquo;t go through. Your post is still here, so try again.
        </p>
      )}
      {open && (
        <div className="mt-2 flex items-center justify-between gap-2">
          {/* something passed on is the whole post: no photo, story or essay beside it */}
          {passing ? <span /> : tools}
          <span className="flex items-center gap-2.5">
            <CountRing used={body.length} />
            <Button type="button" onClick={submit} disabled={!ready || sending}>
              {sending ? "Posting\u2026" : "Post"}
            </Button>
          </span>
        </div>
      )}
    </>
  );

  return (
    <form
      ref={formRef}
      onSubmit={(e) => {
        e.preventDefault();
        send(new FormData(e.currentTarget));
      }}
      aria-busy={sending}
      // opens when she clicks into the text; stays open while focus moves
      // between its own controls. Focusing an icon on a closed box must not
      // open it: that re-render moved the icon mid-click, so the click went
      // nowhere.
      onFocus={(e) => {
        if ((e.target as Element) === areaRef.current || open) setFocused(true);
      }}
      onPointerDown={(e) => {
        if (!open && e.target !== areaRef.current) return;
        held.current = true;
        // Closed, it opens with the click below. Opening under a finger that
        // is still down put the audience button there, and the tap opened that.
        if (open) setFocused(true);
      }}
      onBlur={(e) => {
        const to = e.relatedTarget as Node | null;
        if (to ? !e.currentTarget.contains(to) : !held.current) setFocused(false);
      }}
      onPaste={(e) => {
        const files = Array.from(e.clipboardData.files);
        if (files.length === 0) return;
        e.preventDefault();
        addFiles(files);
      }}
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes("Files")) return;
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false);
      }}
      onDrop={(e) => {
        if (e.dataTransfer.files.length === 0) return;
        e.preventDefault();
        setDragging(false);
        addFiles(Array.from(e.dataTransfer.files));
      }}
      className={full ? `flex flex-1 flex-col ${dragging ? "ring-2 ring-highlight ring-inset" : ""}` : "flex flex-col"}
    >
      <p role="status" className="sr-only">
        {sending && "Posting\u2026"}
      </p>
      {feed && <input type="hidden" name="from" value="feed" />}
      {answered && <input type="hidden" name="remember" value="1" />}
      {found?.search !== undefined && <input type="hidden" name="found_search" value={found.search ? "1" : "0"} />}
      {found?.ai !== undefined && <input type="hidden" name="found_ai" value={found.ai ? "1" : "0"} />}
      {asking && <input type="hidden" name="asking" value="1" />}
      {shared && <input type="hidden" name="share" value={shared.url} />}
      {quote && <input type="hidden" name="quote" value={quote.card.uri} />}
      <input type="hidden" name="kind" value={media.kind} />
      <input type="hidden" name="media" value={JSON.stringify(media.refs)} />
      <input type="hidden" name="visibility" value={toGroup ? "public" : audience} />
      <input type="hidden" name="to_group" value={toGroup} />
      <input type="hidden" name="language" value={language ?? ""} />
      <FilePicker inputRef={mediaInput} accept={MEDIA_FILES} label="Pick photos or a video" multiple onFiles={addFiles} />
      <FilePicker
        inputRef={soundInput}
        accept={SOUND_FILES}
        label="Pick a sound file"
        onFiles={([file]) => {
          setPosted(false);
          setSound(file);
        }}
      />

      {full ? (
        <>
          <div className="flex h-[54px] shrink-0 items-center border-b px-(--gutter) sm:h-14 sm:px-6">
            <button type="button" onClick={close} disabled={sending} className="-ml-2 disabled:opacity-45 h-9 rounded-lg px-2 text-[14.5px] text-ink-2 hover:bg-muted hover:text-foreground">
              Cancel
            </button>
          </div>
          <div inert={sending} className="flex-1 px-(--gutter) pt-3 pb-5 sm:px-6">{inside}</div>
        </>
      ) : (
        <div className={`rounded-(--r-panel) border bg-card py-2.5 pr-2.5 pl-3.5 ${dragging ? "ring-2 ring-highlight" : ""}`}>
          <div inert={sending}>{inside}</div>
          {first?.empty && body.length === 0 && !media.any && !posted && (
            <Beginnings
              onPhotos={addFiles}
              onBegin={(words) => {
                flushSync(() => setBody(words));
                areaRef.current?.focus();
                areaRef.current?.setSelectionRange(words.length, words.length);
              }}
            />
          )}
          {feed && (
            <p role="status" className={posted ? "mt-2 flex items-center justify-between border-t pt-2.5 pr-1.5 text-[13.5px] text-ink-2" : "sr-only"}>
              {posted && (
                <>
                  Posted.
                  {/* the panes are switched by radios (components/split-home), as in the pill */}
                  <label htmlFor="pane-own" className="cursor-pointer py-1 font-medium text-highlight hover:underline">
                    See it on your page
                  </label>
                </>
              )}
            </p>
          )}
        </div>
      )}

      {askWho &&
        createPortal(
          <FirstAudience
            onlyFound={askWho === "found"}
            found={first?.found ?? null}
            onClose={() => setAskWho(null)}
            onAnswer={(who, help) => {
              // the hidden fields have to carry the answer before the form goes
              flushSync(() => {
                setAudience(who);
                if (askWho === "audience") setAnswered(true);
                setFound(help);
                setAskWho(null);
              });
              formRef.current?.requestSubmit();
            }}
          />,
          document.body,
        )}
    </form>
  );
}

const tool = "flex size-[38px] shrink-0 items-center justify-center rounded-lg transition-colors";
const editorLink = `${tool} text-ink-2 hover:bg-muted hover:text-foreground`;

/** Something that goes into the post; the links beside them open another editor. */
function Tool({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} aria-label={label} title={label} className={`${tool} bg-tile text-highlight hover:bg-tonal-hover disabled:opacity-40`}>
      {children}
    </button>
  );
}

function FilePicker({
  inputRef,
  accept,
  label,
  multiple = false,
  onFiles,
}: {
  inputRef: React.RefObject<HTMLInputElement | null>;
  accept: string;
  label: string;
  multiple?: boolean;
  onFiles: (files: File[]) => void;
}) {
  return (
    <input
      ref={inputRef}
      type="file"
      accept={accept}
      multiple={multiple}
      hidden
      aria-label={label}
      onChange={(e) => {
        const files = Array.from(e.target.files ?? []);
        e.target.value = "";
        if (files.length > 0) onFiles(files);
      }}
    />
  );
}

/** Near the end of the 500: a ring that fills, and how many are left. */
function CountRing({ used }: { used: number }) {
  const left = LIMIT - used;
  if (left > 100) return null;
  const r = 9;
  const c = 2 * Math.PI * r;
  const frac = Math.min(1, used / LIMIT);
  const over = left < 0;
  return (
    <span className="flex items-center gap-1.5" role="img" aria-label={over ? `${-left} characters too long` : `${left} characters left`}>
      <span className={`text-[12.5px] tabular-nums ${over ? "font-semibold text-destructive" : "text-muted-foreground"}`}>{left}</span>
      <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden>
        <circle cx="11" cy="11" r={r} fill="none" stroke="var(--border)" strokeWidth="2.2" />
        <circle
          cx="11"
          cy="11"
          r={r}
          fill="none"
          stroke={over ? "var(--destructive)" : "var(--highlight)"}
          strokeWidth="2.2"
          strokeDasharray={`${frac * c} ${c}`}
          strokeLinecap="round"
          transform="rotate(-90 11 11)"
        />
      </svg>
    </span>
  );
}
