"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { X } from "lucide-react";
import { editPostAction } from "@/app/actions";
import type { Post } from "@/lib/posts";

/**
 * Edit a published post's text (body, and title for articles). Native
 * <dialog>, so focus trap, Esc and backdrop come free, the same as the
 * People sheet. Saving sends an Update to her followers. On failure the
 * card shows the usual "Delivery failed · Retry".
 */
export function EditPostDialog({ post, open, onClose }: { post: Post; open: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [body, setBody] = useState(post.body);
  const [title, setTitle] = useState(post.title ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const hasTitle = post.kind === "article";

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      setBody(post.body);
      setTitle(post.title ?? "");
      setError(null);
      d.showModal();
    } else if (!open && d.open) d.close();
  }, [open, post.body, post.title]);

  const changed = body.trim() !== post.body || (hasTitle && title.trim() !== (post.title ?? ""));

  return (
    <dialog
      ref={ref}
      aria-label="Edit post"
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current && !pending) onClose(); // backdrop click
      }}
      className="m-auto w-[min(94vw,560px)] rounded-3xl bg-background p-0 text-foreground shadow-2xl ring-1 ring-border backdrop:bg-black/50 backdrop:backdrop-blur-sm max-sm:mb-0 max-sm:w-full max-sm:max-w-full max-sm:rounded-b-none"
    >
      <form
        className="flex flex-col"
        onSubmit={(e) => {
          e.preventDefault();
          if (!changed) return onClose();
          setError(null);
          startTransition(async () => {
            const r = await editPostAction(post.id, body, hasTitle ? title : undefined).catch(() => ({
              ok: false,
              error: "network",
            }));
            if (r.ok || r.error === "unchanged") onClose();
            else setError(r.error === "empty" ? "A post needs some text." : "Couldn't save — try again.");
          });
        }}
      >
        <div className="flex items-center justify-between border-b px-4 py-3">
          <h2 className="text-[17px] font-bold tracking-tight">Edit post</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex size-9 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <X className="size-5" />
          </button>
        </div>
        <div className="flex flex-col gap-3 p-4">
          {hasTitle && (
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Title"
              aria-label="Title"
              className="w-full rounded-xl bg-muted/50 px-3 py-[11px] text-[16px] leading-[22px] font-semibold outline-none ring-1 ring-border focus:ring-2 focus:ring-primary"
            />
          )}
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            rows={6}
            autoFocus
            aria-label="Text"
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) e.currentTarget.form?.requestSubmit();
            }}
            className="pane-scroll w-full resize-y rounded-xl bg-muted/50 px-3 py-[11px] text-[16px] leading-[22px] outline-none sm:text-[15px] ring-1 ring-border focus:ring-2 focus:ring-primary"
          />
          <p className="text-[13px] text-muted-foreground">
            Followers&rsquo; servers get the new text and mark the post as edited. Photos and video stay as posted.
          </p>
          {error && <p className="text-[13.5px] font-medium text-destructive">{error}</p>}
        </div>
        <div className="flex justify-end gap-2 border-t px-4 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-4 py-2 text-[14.5px] font-medium hover:bg-muted"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={pending || !changed}
            className="rounded-lg bg-primary px-4 py-2 text-[14.5px] font-medium text-primary-foreground transition-opacity hover:bg-primary/90 disabled:opacity-50"
          >
            {pending ? "Saving…" : "Save"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
