"use client";

import { useState } from "react";
import { deletePostAction, retryDeliveryAction } from "@/app/actions";
import type { Post } from "@/lib/posts";

/**
 * Owner-only affordances on an archive card (issue #7): delivery state,
 * retry, and a two-step delete. Never rendered for the public.
 */
export function PostAdmin({ post }: { post: Post }) {
  const [confirming, setConfirming] = useState(false);

  return (
    <div className="flex items-center gap-2 text-xs">
      {post.delivery_state === "failed" && (
        <span className="border px-1.5 py-0.5 text-[11px]">
          delivery failed
          <form action={retryDeliveryAction} className="ml-2 inline">
            <input type="hidden" name="id" value={post.id} />
            <button type="submit" className="underline underline-offset-2">
              retry
            </button>
          </form>
        </span>
      )}
      {confirming ? (
        <span className="flex items-center gap-1 text-muted-foreground">
          delete this post everywhere?
          <form action={deletePostAction} className="inline">
            <input type="hidden" name="id" value={post.id} />
            <button type="submit" className="border px-1.5 py-0.5 font-medium">
              yes, delete
            </button>
          </form>
          <button type="button" className="underline underline-offset-2" onClick={() => setConfirming(false)}>
            keep
          </button>
        </span>
      ) : (
        <button
          type="button"
          className="text-muted-foreground underline underline-offset-2 hover:text-foreground"
          onClick={() => setConfirming(true)}
        >
          delete
        </button>
      )}
    </div>
  );
}
