"use client";

import { useEffect, useRef } from "react";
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
 * The follow bar (design round 3): one quiet line under the stories, an
 * italic prompt, "/" focuses it from anywhere on the page. Accepts
 * addresses (@name@host) and profile links; Follow appears once she types,
 * and shows its own pending state while the lookup + signed Follow run.
 */
const ERRORS: Record<string, string> = {
  invalid: "That isn’t an address. Addresses look like @lea@lea.publik.social or @lea@mastodon.social; a link to their profile or their own site works too.",
  lookup: "Couldn’t find anyone there. Check the spelling, or paste a link to their profile.",
  unreachable: "Their server didn’t answer. Try again in a moment.",
};

export function FollowForm({
  shortcut = false,
  wideOnly = false,
  error,
}: {
  shortcut?: boolean;
  /** the bar shows beside her page only; a failed follow is still told on phones, where the form is in the People sheet */
  wideOnly?: boolean;
  error?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!shortcut) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      e.preventDefault();
      input.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [shortcut]);

  const message = error ? ERRORS[error] : undefined;
  return (
    <>
      <form
        action={followAction}
        className={`group flex h-[46px] items-center gap-2.5 pr-1.5 pl-1.5 ${wideOnly ? "max-lg:hidden" : ""} ${fieldShellClass}`}
      >
        <span className="flex size-6 shrink-0 items-center justify-center rounded-[9px] bg-tile text-highlight">
          <PlusIcon className="size-[15px]" strokeWidth={1.6} />
        </span>
        <input
          ref={input}
          name="handle"
          placeholder="Follow someone: @lea@lea.publik.social"
          aria-describedby={message ? "follow-error" : undefined}
          aria-label="Address or profile link to follow"
          autoComplete="off"
          spellCheck={false}
          required
          className="peer h-full min-w-0 flex-1 bg-transparent text-[16px] leading-[22px] outline-none placeholder:font-serif placeholder:text-[16px] placeholder:text-muted-foreground placeholder:italic sm:text-[15px]"
        />
        {shortcut && <kbd className="shrink-0 rounded-[5px] border px-1.5 text-[10.5px] text-muted-foreground peer-focus:hidden peer-[:not(:placeholder-shown)]:hidden">/</kbd>}
        <span className="hidden shrink-0 peer-[:not(:placeholder-shown)]:block">
          <SubmitButton />
        </span>
      </form>
      {message && (
        <p id="follow-error" role="alert" className="-mt-1 rounded-lg bg-destructive/10 px-3 py-2 text-[13.5px] text-destructive">
          {message}
        </p>
      )}
    </>
  );
}
