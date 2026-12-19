"use client";

import { useFormStatus } from "react-dom";
import { followAction } from "@/app/actions";

function Submit({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="ml-1 flex h-6 shrink-0 items-center rounded-md bg-tile px-2.5 text-[12px] font-medium text-highlight transition-colors hover:bg-tile/70 disabled:opacity-50"
    >
      {pending ? "…" : label}
    </button>
  );
}

/** One-tap follow for a person spotted in a thread. */
export function FollowButton({ handle, label = "follow" }: { handle: string; label?: string }) {
  return (
    <form action={followAction} className="inline">
      <input type="hidden" name="handle" value={handle} />
      <Submit label={label} />
    </form>
  );
}
