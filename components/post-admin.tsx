"use client";

import { useState } from "react";
import { AlertCircle, RotateCw, Trash2 } from "lucide-react";
import { deletePostAction, retryDeliveryAction } from "@/app/actions";
import type { Post } from "@/lib/posts";

/**
 * Owner-only affordances on an archive card (issue #7): delivery state,
 * retry, and a two-step delete. Never rendered for the public.
 */
export function PostAdmin({ post }: { post: Post }) {
  const [confirming, setConfirming] = useState(false);

  return (
    <div className="mt-2 -ml-2 flex flex-wrap items-center gap-1 text-xs">
      {post.delivery_state === "failed" && (
        <span className="flex items-center gap-1.5 rounded-full bg-destructive/10 py-1 pr-1 pl-2.5 font-medium text-destructive">
          <AlertCircle className="size-3.5" />
          Delivery failed
          <form action={retryDeliveryAction} className="inline">
            <input type="hidden" name="id" value={post.id} />
            <button
              type="submit"
              className="flex items-center gap-1 rounded-full bg-card px-2 py-0.5 text-foreground ring-1 ring-border hover:bg-muted"
            >
              <RotateCw className="size-3" />
              Retry
            </button>
          </form>
        </span>
      )}
      {confirming ? (
        <span className="flex items-center gap-1.5 pl-2 text-muted-foreground">
          Delete this post everywhere?
          <form action={deletePostAction} className="inline">
            <input type="hidden" name="id" value={post.id} />
            <button
              type="submit"
              className="rounded-full bg-destructive px-2.5 py-1 font-medium text-white hover:bg-destructive/90"
            >
              Yes, delete
            </button>
          </form>
          <button
            type="button"
            className="rounded-full px-2.5 py-1 font-medium text-foreground hover:bg-muted"
            onClick={() => setConfirming(false)}
          >
            Keep
          </button>
        </span>
      ) : (
        <button
          type="button"
          aria-label="Delete post"
          title="Delete"
          className="flex size-8 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
          onClick={() => setConfirming(true)}
        >
          <Trash2 className="size-4" />
        </button>
      )}
    </div>
  );
}
