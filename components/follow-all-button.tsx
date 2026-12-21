"use client";

import { useFormStatus } from "react-dom";

/** Follow all's own pending line: following 30 people takes a little while. */
export function FollowAllButton({ count }: { count: number }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending || count === 0}
      className="h-10 shrink-0 rounded-lg bg-primary px-4 text-[14.5px] font-medium text-primary-foreground transition hover:opacity-90 disabled:opacity-60"
    >
      {pending ? "Following… this can take a minute" : count === 0 ? "You follow everyone here" : `Follow all ${count}`}
    </button>
  );
}
