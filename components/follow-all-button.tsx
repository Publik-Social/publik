"use client";

import { useFormStatus } from "react-dom";
import { buttonVariants } from "@/components/ui/button";

/** Follow all's own pending line: following 30 people takes a little while. */
export function FollowAllButton({ count }: { count: number }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending || count === 0}
      className={buttonVariants()}
    >
      {pending ? "Following… this can take a minute" : count === 0 ? "You follow everyone here" : `Follow all ${count}`}
    </button>
  );
}
