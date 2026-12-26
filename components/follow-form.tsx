"use client";

import { useFormStatus } from "react-dom";
import { followAction } from "@/app/actions";
import { PlusIcon } from "@/components/icons";
import { buttonVariants } from "@/components/ui/button";
import { fieldShellClass } from "@/components/ui/input";

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className={buttonVariants({ size: "sm" })}
    >
      {pending ? "Looking up…" : "Follow"}
    </button>
  );
}

/**
 * Following someone new, at the top of the People sheet (it was also a bar
 * over the feed until 2026-12-26). Accepts addresses (@name@host) and
 * profile links; Follow appears once she types, and shows its own pending
 * state while the lookup + signed Follow run.
 */
const ERRORS: Record<string, string> = {
  invalid: "That isn’t an address. Addresses look like @lea@lea.publik.social or @lea@mastodon.social; a link to their profile or their own site works too.",
  lookup: "Couldn’t find anyone there. Check the spelling, or paste a link to their profile.",
  unreachable: "Their server didn’t answer. Try again in a moment.",
};

export function FollowForm({ error }: { error?: string }) {
  const message = error ? ERRORS[error] : undefined;
  return (
    <>
      <form
        action={followAction}
        className={`group flex h-[46px] items-center gap-2.5 pr-1.5 pl-1.5 ${fieldShellClass}`}
      >
        <span className="flex size-6 shrink-0 items-center justify-center rounded-[9px] bg-tile text-highlight">
          <PlusIcon className="size-[15px]" strokeWidth={1.6} />
        </span>
        <input
          name="handle"
          placeholder="Follow someone: @lea@lea.publik.social"
          aria-describedby={message ? "follow-error" : undefined}
          aria-label="Address or profile link to follow"
          autoComplete="off"
          spellCheck={false}
          required
          className="peer h-full min-w-0 flex-1 bg-transparent text-[16px] leading-[22px] outline-none placeholder:font-serif placeholder:text-[16px] placeholder:text-muted-foreground placeholder:italic sm:text-[15px]"
        />
        <span className="hidden shrink-0 peer-[:not(:placeholder-shown)]:block">
          <SubmitButton />
        </span>
      </form>
      {message && (
        <p id="follow-error" role="alert" className="mt-2 rounded-lg bg-destructive/10 px-3 py-2 text-[13.5px] text-destructive">
          {message}
        </p>
      )}
    </>
  );
}
