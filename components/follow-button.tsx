"use client";

import { useFormStatus } from "react-dom";
import { followAction } from "@/app/actions";

function Submit({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="flex h-8 shrink-0 items-center rounded-lg bg-primary px-3.5 text-[13.5px] font-medium text-primary-foreground transition hover:opacity-90 disabled:opacity-60"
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
