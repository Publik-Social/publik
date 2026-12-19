"use client";

import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { followAction } from "@/app/actions";

function SubmitButton() {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" variant="outline" disabled={pending}>
      {pending ? "looking up…" : "Follow"}
    </Button>
  );
}

/**
 * The follow box: accepts handles (@name@host) and profile URLs. The submit
 * shows its own pending state — the lookup + signed Follow takes a beat.
 */
export function FollowForm() {
  return (
    <form action={followAction} className="flex gap-2">
      <Input
        name="handle"
        placeholder="@someone@server.social or profile URL"
        aria-label="Handle or profile URL to follow"
        autoComplete="off"
        spellCheck={false}
      />
      <SubmitButton />
    </form>
  );
}
