"use client";

import { useTransition } from "react";
import { unfollowBlogAction } from "@/app/actions";
import { buttonVariants } from "@/components/ui/button";

/** Stays on the list, so several can go in a row. */
export function UnfollowBlog({ id, name }: { id: string; name: string }) {
  const [pending, startTransition] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      aria-label={`Unfollow ${name}`}
      onClick={() => startTransition(async () => void (await unfollowBlogAction(id).catch(() => undefined)))}
      className={buttonVariants({ variant: "secondary", size: "sm" })}
    >
      {pending ? "\u2026" : "Unfollow"}
    </button>
  );
}
