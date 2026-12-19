"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Images, Lock, PenLine } from "lucide-react";
import { Button } from "@/components/ui/button";
import { createPostAction } from "@/app/actions";

/**
 * One-keystroke publishing from the home page. It sits right under her
 * profile header, so no avatar of its own: one quiet line until she
 * clicks in, then it grows and shows Post. Photos, video and stories go
 * through the full composer (Media / New post); articles open /write
 * (the pen, with a count of unfinished drafts).
 */
export function QuickNote({
  followersOnly = false,
  drafts = 0,
}: {
  /** her profile is private: posts go to followers only */
  followersOnly?: boolean;
  /** unfinished article drafts (shown on the article button) */
  drafts?: number;
}) {
  const articleTitle = drafts > 0 ? `Write an article · ${drafts} draft${drafts === 1 ? "" : "s"}` : "Write an article";
  const formRef = useRef<HTMLFormElement>(null);
  const [length, setLength] = useState(0);
  const [focused, setFocused] = useState(false);
  const open = focused || length > 0;
  // Safari (and iOS) don't focus a link or button when it's clicked, so
  // the textarea blurs with nowhere to go and the box closed mid-click,
  // taking Media / Article with it. While a press inside the box is under
  // way, a blur doesn't close it; once the press ends (and its click has
  // run), it closes only if focus really left.
  const pressing = useRef(false);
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
      onSubmit={() => {
        if (formRef.current) {
          const area = formRef.current.elements.namedItem("body") as HTMLTextAreaElement;
          // let the action read the value first, then clear after submit
          setTimeout(() => {
            area.value = "";
            setLength(0);
          }, 50);
        }
      }}
      // stays open while focus moves between its own controls
      onFocus={() => setFocused(true)}
      onPointerDown={() => {
        pressing.current = true;
      }}
      onBlur={(e) => {
        if (pressing.current) return;
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setFocused(false);
      }}
      className="flex flex-col"
    >
      <input type="hidden" name="kind" value="note" />
      <input type="hidden" name="media" defaultValue="[]" />
      <div className="flex items-start gap-2">
        <textarea
          name="body"
          rows={1}
          required
          placeholder="Write something…"
          aria-label="Write a note"
          className={`field-sizing-content w-full resize-none bg-transparent py-1.5 text-[16px] leading-[1.45] outline-none placeholder:text-muted-foreground/80 ${open ? "min-h-[76px]" : "min-h-0"}`}
          onChange={(e) => setLength(e.target.value.length)}
          onKeyDown={(e) => {
            if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
              e.preventDefault();
              formRef.current?.requestSubmit();
            }
          }}
        />
        {!open && (
          <span className="flex shrink-0 items-center">
            <Link
              href="/write"
              aria-label={articleTitle}
              title={articleTitle}
              className="relative flex size-9 items-center justify-center rounded-full text-primary transition-colors hover:bg-primary/10 dark:text-accent-foreground"
            >
              <PenLine className="size-[18px]" strokeWidth={2} />
              {drafts > 0 && <DraftBadge n={drafts} />}
            </Link>
            <Link
              href="/compose"
              aria-label="Photos, video, stories"
              title="Photos, video, stories"
              className="flex size-9 items-center justify-center rounded-full text-primary transition-colors hover:bg-primary/10 dark:text-accent-foreground"
            >
              <Images className="size-[18px]" strokeWidth={2} />
            </Link>
          </span>
        )}
      </div>
      {open && (
        <div className="mt-2 flex items-center justify-between border-t pt-2.5">
          <span className="-ml-1.5 flex items-center">
            <Link
              href="/compose"
              className="flex h-8 items-center gap-1.5 rounded-full px-2.5 text-[13px] font-medium text-primary transition-colors hover:bg-primary/10 dark:text-accent-foreground"
              title="Photos, video, stories"
            >
              <Images className="size-4" strokeWidth={2} />
              Media
            </Link>
            <Link
              href="/write"
              className="relative flex h-8 items-center gap-1.5 rounded-full px-2.5 text-[13px] font-medium text-primary transition-colors hover:bg-primary/10 dark:text-accent-foreground"
              title={articleTitle}
            >
              <PenLine className="size-4" strokeWidth={2} />
              Article
              {drafts > 0 && <span className="text-muted-foreground">· {drafts}</span>}
            </Link>
          </span>
          <div className="flex items-center gap-3">
            {followersOnly && (
              <span className="flex items-center gap-1 text-[12px] text-muted-foreground" title="Your profile is private">
                <Lock className="size-3" />
                Followers only
              </span>
            )}
            <span className="hidden text-[11px] text-muted-foreground sm:inline">⌘↵</span>
            <Button type="submit" size="sm" className="h-8 px-4 font-semibold" disabled={length === 0}>
              Post
            </Button>
          </div>
        </div>
      )}
    </form>
  );
}

/** How many article drafts wait, on the closed composer's article button. */
function DraftBadge({ n }: { n: number }) {
  return (
    <span className="absolute top-0.5 right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold leading-none text-primary-foreground">
      {n > 9 ? "9+" : n}
    </span>
  );
}
