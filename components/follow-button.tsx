"use client";

import { useFormStatus } from "react-dom";
import { followAction } from "@/app/actions";

function Submit({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="h-6 shrink-0 border px-2 text-xs leading-none hover:bg-accent disabled:opacity-50"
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
