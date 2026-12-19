"use client";

import { useFormStatus } from "react-dom";
import { followAction } from "@/app/actions";

function Submit({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="shrink-0 px-2 text-xs font-medium underline-offset-2 hover:underline disabled:opacity-50"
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
