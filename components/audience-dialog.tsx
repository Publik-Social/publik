"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { setAudienceAction } from "@/app/actions";
import { AudienceChoice } from "@/components/audience-choice";
import type { Post } from "@/lib/posts";
import type { Reactions } from "@/lib/reactions";

/** "Who can see this" from a post's ⋯ menu. A native <dialog>, like Edit. */
export function AudienceDialog({ post, reactions, onClose }: { post: Post; reactions: Reactions; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  const who = post.supporters ? "supporters" : post.visibility;
  const [failed, setFailed] = useState(false);
  const [pending, begin] = useTransition();
  useEffect(() => {
    if (!ref.current?.open) ref.current?.showModal();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-label="Who can see this post"
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current && !pending) onClose(); // backdrop click
      }}
      className="m-auto w-[min(94vw,480px)] rounded-3xl bg-background p-5 text-foreground shadow-2xl ring-1 ring-border backdrop:bg-black/50 backdrop:backdrop-blur-sm max-sm:mb-0 max-sm:w-full max-sm:max-w-full max-sm:rounded-b-none"
    >
      <AudienceChoice
        title="Who can see this post?"
        posts={[{ who, reactions }]}
        options={post.supporters ? ["supporters", "public", "private", "me"] : ["public", "private", "me"]}
        start={who}
        yes="Change"
        busy="Changing…"
        pending={pending}
        onNo={onClose}
        onYes={(who) => {
          setFailed(false);
          begin(async () => {
            const r = await setAudienceAction([post.id], who).catch(() => ({ ok: false }));
            if (!r.ok) return setFailed(true);
            onClose();
            router.refresh();
          });
        }}
      />
      {failed && (
        <p role="alert" className="mt-3 text-[13.5px] font-medium text-destructive">
          That didn&rsquo;t work. Try again.
        </p>
      )}
    </dialog>
  );
}
