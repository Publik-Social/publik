"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { createPortal, flushSync } from "react-dom";
import { AudienceToggle } from "@/components/audience-toggle";
import { Beginnings } from "@/components/beginnings";
import { FirstAudience } from "@/components/first-audience";
import { GroupAudience, PostToPicker, postLabel, type PostToGroup } from "@/components/post-to-picker";
import { LanguagePicker } from "@/components/language-picker";
import type { FirstPost } from "@/lib/first-post";
import type { Visibility } from "@/lib/privacy";
import { EssayIcon, MediaIcon } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { ActorAvatar } from "@/components/actor-avatar";
import { createPostAction } from "@/app/actions";

/**
 * One-keystroke publishing from the home page. It sits right under her
 * profile header, so no avatar of its own: one quiet line until she
 * clicks in, then it grows and shows Post. Photos, video and stories go
 * through the full composer (Media / New post); articles open /write
 * (the pen, with a count of unfinished drafts).
 */
export function QuickNote({
  defaultAudience = "private",
  defaultLanguage = null,
  myLanguages = [],
  drafts = 0,
  me,
  groups = [],
  feed = false,
  first,
}: {
  /** nothing posted yet: ways to begin, and asking once who can see it */
  first?: FirstPost;
  /** in the feed, where her own posts don't show: once it's out, say so and link to it */
  feed?: boolean;
  /** groups she joined: "Post to" lists them */
  groups?: PostToGroup[];
  /** the language a new post starts in (her last one) */
  defaultLanguage?: string | null;
  /** her reading languages: top of the language list */
  myLanguages?: string[];
  /** her avatar at the start of the line (desktop) */
  me?: { name: string; avatarUrl: string | null };
  /** who a new post goes to unless she taps the audience chip */
  defaultAudience?: Visibility;
  /** unfinished article drafts (shown on the article button) */
  drafts?: number;
}) {
  const articleTitle = drafts > 0 ? `Write an essay · ${drafts} draft${drafts === 1 ? "" : "s"}` : "Write an essay";
  const formRef = useRef<HTMLFormElement>(null);
  const [length, setLength] = useState(0);
  const [audience, setAudience] = useState<Visibility>(defaultAudience);
  const [language, setLanguage] = useState<string | null>(defaultLanguage);
  const [focused, setFocused] = useState(false);
  const [toGroup, setToGroup] = useState("");
  const [asking, setAsking] = useState(false);
  // she answered the question, or already picked an audience for this post herself
  const [answered, setAnswered] = useState(false);
  const chose = useRef(false);
  // she just posted from the feed: the action comes back to /?posted=1
  const sent = useSearchParams()?.get("posted") === "1" && feed;
  const [posted, setPosted] = useState(sent);
  const open = focused || length > 0;
  // Safari (and iOS) don't focus a link or button when it's clicked, so
  // the textarea blurs with nowhere to go and the box closed mid-click,
  // taking Media / Article with it. While a press inside the box is under
  // way, a blur doesn't close it; once the press ends (and its click has
  // run), it closes only if focus really left.
  const pressing = useRef(false);
  // "Posted." is said once: a reload or a shared address shouldn't repeat it
  useEffect(() => {
    if (sent) window.history.replaceState(null, "", "/");
  }, [sent]);
  useEffect(() => {
    const release = () => {
      if (!pressing.current) return;
      pressing.current = false;
      setTimeout(() => {
        if (!formRef.current?.contains(document.activeElement)) setFocused(false);
      }, 0);
    };
    window.addEventListener("pointerup", release);
    window.addEventListener("pointercancel", release);
    return () => {
      window.removeEventListener("pointerup", release);
      window.removeEventListener("pointercancel", release);
    };
  }, []);

  return (
    <form
      ref={formRef}
      action={createPostAction}
      onSubmit={(e) => {
        if (first?.ask && !toGroup && !answered && !chose.current) {
          e.preventDefault();
          setAsking(true);
          return;
        }
        if (formRef.current) {
          const area = formRef.current.elements.namedItem("body") as HTMLTextAreaElement;
          // let the action read the value first, then clear after submit
          setTimeout(() => {
            area.value = "";
            setLength(0);
          }, 50);
        }
      }}
      // opens when she clicks into the text; stays open while focus moves
      // between its own controls. Focusing Media or Essay on a closed box
      // must not open it: that re-render removed the link mid-click, so
      // the click went nowhere.
      onFocus={(e) => {
        if (e.target instanceof HTMLTextAreaElement || open) setFocused(true);
      }}
      onPointerDown={() => {
        pressing.current = true;
      }}
      onBlur={(e) => {
        if (pressing.current) return;
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setFocused(false);
      }}
      className="@container flex flex-col"
    >
      {feed && <input type="hidden" name="from" value="feed" />}
      {answered && <input type="hidden" name="remember" value="1" />}
      <input type="hidden" name="kind" value="note" />
      <input type="hidden" name="media" defaultValue="[]" />
      <input type="hidden" name="visibility" value={toGroup ? "public" : audience} />
      <input type="hidden" name="language" value={language ?? ""} />
      <div className={`flex gap-3 ${open ? "items-start" : "items-center"}`}>
        {me && (
          <span className="shrink-0 max-sm:hidden">
            <ActorAvatar src={me.avatarUrl} name={me.name} size={30} />
          </span>
        )}
        <textarea
          name="body"
          rows={1}
          required
          placeholder="Write a post"
          aria-label="Write a note"
          className={`field-sizing-content w-full resize-none bg-transparent py-1.5 text-[16px] leading-[26px] outline-none placeholder:font-serif placeholder:text-[18px] placeholder:text-muted-foreground placeholder:italic sm:placeholder:text-[20px] ${open ? "min-h-[76px]" : "min-h-0"}`}
          onChange={(e) => {
            setLength(e.target.value.length);
            setPosted(false);
          }}
          onKeyDown={(e) => {
            if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
              e.preventDefault();
              formRef.current?.requestSubmit();
            }
          }}
        />
        {!open && (
          <span className="flex shrink-0 items-center gap-2">
            <Link href="/compose" aria-label="Photos or video" title="Photos or video" className={chip}>
              <Tile>
                <MediaIcon className="size-[15px]" />
              </Tile>
              <span className="max-sm:hidden">Media</span>
            </Link>
            <Link href="/write" aria-label={articleTitle} title={articleTitle} className={`relative ${chip}`}>
              <Tile>
                <EssayIcon className="size-[15px]" />
              </Tile>
              <span className="max-sm:hidden">Essay</span>
              {drafts > 0 && <DraftBadge n={drafts} />}
            </Link>
            <Button type="submit" className="disabled:opacity-100" disabled={length === 0}>
              Post
            </Button>
          </span>
        )}
      </div>
      {open && <GroupAudience group={groups.find((g) => g.actorUri === toGroup)} className="mt-2" />}
      {open && (
        // where it doesn't all fit on one line (phones, small windows), who
        // sees it and the language get a line of their own above Post
        <div className="mt-2 flex flex-wrap items-center justify-between gap-y-2 border-t pt-2.5">
          <span className="flex items-center gap-2">
            <Link href="/compose" className={chip} aria-label="Photos or video" title="Photos or video">
              <Tile>
                <MediaIcon className="size-[15px]" />
              </Tile>
              <span className="max-sm:hidden">Media</span>
            </Link>
            <Link href="/write" className={`relative ${chip}`} aria-label={articleTitle} title={articleTitle}>
              <Tile>
                <EssayIcon className="size-[15px]" />
              </Tile>
              <span className="max-sm:hidden">Essay</span>
              {drafts > 0 && <span className="text-muted-foreground max-sm:hidden">· {drafts}</span>}
              {drafts > 0 && (
                <span className="sm:hidden">
                  <DraftBadge n={drafts} />
                </span>
              )}
            </Link>
          </span>
          <div className="contents @min-[640px]:ml-auto @min-[640px]:flex @min-[640px]:items-center @min-[640px]:gap-3">
            <div className="-order-1 -ml-2.5 flex w-full flex-wrap items-center gap-1 @min-[640px]:order-none @min-[640px]:ml-0 @min-[640px]:w-auto @min-[640px]:flex-nowrap @min-[640px]:gap-3">
              <LanguagePicker value={language} onChange={setLanguage} mine={myLanguages} />
              <PostToPicker groups={groups} value={toGroup} onChange={setToGroup} />
              {!toGroup && (
                <AudienceToggle
                  value={audience}
                  onChange={(next) => {
                    chose.current = true;
                    setAudience(next);
                  }}
                />
              )}
            </div>
            <span className="hidden text-[12px] text-muted-foreground @min-[640px]:inline">⌘↵</span>
            <Button type="submit" disabled={length === 0} className="max-w-[14rem]">
              <span className="truncate">{postLabel(groups, toGroup)}</span>
            </Button>
          </div>
        </div>
      )}
      {first?.empty && length === 0 && !posted && (
        <Beginnings
          onBegin={(words) => {
            const area = formRef.current?.elements.namedItem("body") as HTMLTextAreaElement | null;
            if (!area) return;
            area.value = words;
            setLength(words.length);
            area.focus();
            area.setSelectionRange(words.length, words.length);
          }}
        />
      )}
      {/* on the body: the form is a size container, which would hold a fixed sheet inside it */}
      {asking &&
        createPortal(
          <FirstAudience
            onClose={() => setAsking(false)}
            onAnswer={(who) => {
              // the hidden fields have to carry the answer before the form goes
              flushSync(() => {
                setAudience(who);
                setAnswered(true);
                setAsking(false);
              });
              formRef.current?.requestSubmit();
            }}
          />,
          document.body,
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
    </form>
  );
}

/** Media / Essay: a quiet bordered chip with a tinted icon tile (design round 3). */
const chip =
  "flex h-[38px] items-center gap-2 rounded-lg border border-tonal-edge bg-tonal pr-3.5 pl-[6px] text-[13.5px] font-medium text-ink-2 transition-colors hover:bg-tonal-hover hover:text-foreground max-sm:border-0 max-sm:bg-transparent max-sm:p-0";

/** the tinted icon tile; on phones it grows into the button itself (36px), as in the mock */
function Tile({ children }: { children: React.ReactNode }) {
  return (
    <span className="flex size-6 items-center justify-center rounded-[9px] bg-tile text-highlight max-sm:size-9 max-sm:rounded-lg [&_svg]:max-sm:size-[19px]">
      {children}
    </span>
  );
}

/** How many article drafts wait, on the closed composer's essay button. */
function DraftBadge({ n }: { n: number }) {
  return (
    <span className="absolute -top-1.5 -right-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-highlight px-1 text-[10px] font-semibold leading-none text-highlight-foreground ring-2 ring-card">
      {n > 9 ? "9+" : n}
    </span>
  );
}
