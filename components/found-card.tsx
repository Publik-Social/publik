"use client";

import { useState, useTransition } from "react";
import { saveFoundAction } from "@/app/actions";
import { FoundQuestions, foundDone } from "@/components/found-questions";
import { Button } from "@/components/ui/button";
import type { Found } from "@/lib/found";

/**
 * In the feed of someone who has posts for everyone and hasn't been asked
 * who may show them (lib/found). It goes away when she answers.
 */
export function FoundCard({ answers, before }: { answers: Found; before: boolean }) {
  const [found, setFound] = useState(answers);
  const [failed, setFailed] = useState(false);
  const [pending, start] = useTransition();
  const save = () =>
    start(async () => {
      setFailed(false);
      try {
        await saveFoundAction(found);
      } catch {
        setFailed(true);
      }
    });
  return (
    <section aria-label="Can people find you in search?" className="rounded-(--r-panel) border bg-card px-4 pt-4 pb-4">
      <h2 className="font-display text-[22px] leading-tight tracking-[-0.02em]">Can people find you in search?</h2>
      <p className="mt-2 text-[14px] text-ink-2">
        {before
          ? "Search engines and AI assistants can already show what you’ve posted for everyone. We should have said so more clearly. Now you can choose. Until you answer, nothing changes."
          : "Some of what you’ve posted is for everyone. You choose if search engines and AI assistants can show it. Until you answer, we ask them not to."}
      </p>
      <FoundQuestions value={found} onChange={setFound} />
      <p className="mt-3 text-[13.5px] text-muted-foreground">Posts for followers stay out either way. You can change your answers in Settings.</p>
      <Button type="button" className="mt-3.5" disabled={!foundDone(found) || pending} onClick={save}>
        {pending ? "Saving…" : "Save my answers"}
      </Button>
      {failed && (
        <p role="alert" className="mt-3 text-[13.5px] font-medium text-destructive">
          That didn&rsquo;t save. Try again.
        </p>
      )}
    </section>
  );
}
