"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { Images, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { createPostAction } from "@/app/actions";

/**
 * One-keystroke publishing from the home page. It sits right under her
 * profile header, so no avatar of its own: one quiet line until she
 * clicks in, then it grows and shows Post. Photos, video, articles and
 * stories go through the full composer ("Media & more" / New post).
 */
export function QuickNote({
  followersOnly = false,
}: {
  /** her profile is private: posts go to followers only */
  followersOnly?: boolean;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const [length, setLength] = useState(0);
  const [focused, setFocused] = useState(false);
  const open = focused || length > 0;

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
      onBlur={(e) => {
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
          <Link
            href="/compose"
            aria-label="Photos, video, articles, stories"
            title="Photos, video, articles, stories"
            className="flex size-9 shrink-0 items-center justify-center rounded-full text-primary transition-colors hover:bg-primary/10 dark:text-accent-foreground"
          >
            <Images className="size-[18px]" strokeWidth={2} />
          </Link>
        )}
      </div>
      {open && (
        <div className="mt-2 flex items-center justify-between border-t pt-2.5">
          <Link
            href="/compose"
            className="-ml-1.5 flex h-8 items-center gap-1.5 rounded-full px-2.5 text-[13px] font-medium text-primary transition-colors hover:bg-primary/10 dark:text-accent-foreground"
            title="Photos, video, articles, stories"
          >
            <Images className="size-4" strokeWidth={2} />
            Media & more
          </Link>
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
