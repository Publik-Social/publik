"use client";

import { useFormStatus } from "react-dom";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { followAction } from "@/app/actions";

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" size="sm" disabled={pending} className="h-8 shrink-0">
      {pending ? "Looking up…" : "Follow"}
    </Button>
  );
}

/**
 * The follow box: accepts handles (@name@host) and profile URLs. The submit
 * shows its own pending state — the lookup + signed Follow takes a beat.
 */
export function FollowForm() {
  return (
    <form
      action={followAction}
      className="flex items-center gap-2 rounded-lg bg-muted py-1 pr-1 pl-3.5 ring-1 ring-transparent transition focus-within:bg-card focus-within:ring-ring/40"
    >
      <Search className="size-4 shrink-0 text-muted-foreground" strokeWidth={2} />
      <input
        name="handle"
        placeholder="Follow someone by their address, like @mira@mira.blog"
        aria-label="Handle or profile URL to follow"
        autoComplete="off"
        spellCheck={false}
        className="h-8 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground sm:text-sm"
      />
      <SubmitButton />
    </form>
  );
}
