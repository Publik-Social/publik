"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { Images, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ActorAvatar } from "@/components/actor-avatar";
import { createPostAction } from "@/app/actions";

/** One-keystroke publishing: a quick note from the home page (full composer for photos/articles). */
export function QuickNote({
  name,
  avatarSrc,
  followersOnly = false,
}: {
  name?: string;
  avatarSrc?: string | null;
  /** her profile is private: posts go to followers only */
  followersOnly?: boolean;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const [length, setLength] = useState(0);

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
      className="flex gap-3"
    >
      <ActorAvatar src={avatarSrc} name={name ?? "me"} size={42} />
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <input type="hidden" name="kind" value="note" />
        <input type="hidden" name="media" defaultValue="[]" />
        <textarea
          name="body"
          rows={2}
          required
          placeholder="What's happening?"
          aria-label="Write a note"
          className="field-sizing-content min-h-[52px] w-full resize-none bg-transparent pt-2.5 text-[16px] leading-[1.45] outline-none placeholder:text-muted-foreground/80"
          onChange={(e) => setLength(e.target.value.length)}
          onKeyDown={(e) => {
            if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
              e.preventDefault();
              formRef.current?.requestSubmit();
            }
          }}
        />
        <div className="flex items-center justify-between border-t pt-2.5">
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
      </div>
    </form>
  );
}
