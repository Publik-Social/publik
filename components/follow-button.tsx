"use client";

import { useFormStatus } from "react-dom";
import { followAction } from "@/app/actions";
import { buttonVariants } from "@/components/ui/button";

function Submit({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className={buttonVariants({ size: "sm" })}
    >
      {pending ? "…" : label}
    </button>
  );
}

/** One-tap follow for a person spotted in a thread. */
export function FollowButton({ handle, label = "Follow", next }: { handle: string; label?: string; next?: string }) {
  return (
    <form action={followAction} className="inline">
      <input type="hidden" name="handle" value={handle} />
      {next && <input type="hidden" name="next" value={next} />}
      <Submit label={label} />
    </form>
  );
}
