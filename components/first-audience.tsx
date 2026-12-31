"use client";

import { useState } from "react";
import { FoundQuestions, foundDone } from "@/components/found-questions";
import { Sheet } from "@/components/sheet";
import { Button } from "@/components/ui/button";
import type { Found } from "@/lib/found";
import type { Visibility } from "@/lib/privacy";

const FOLLOWERS = "Nobody follows you yet, so for now only you can see it. People who follow you later won’t get it.";

/**
 * Asked once, at the first post: who can see it, and with her first post for
 * everyone also who can help people find it. Nothing is picked for her.
 */
export function FirstAudience({
  onlyFound,
  found,
  onAnswer,
  onClose,
}: {
  /** she has said who sees it already: only the second step */
  onlyFound: boolean;
  /** her answers so far, or null when the second step isn't needed */
  found: Found | null;
  onAnswer: (who: Visibility, found: Found | null) => void;
  onClose: () => void;
}) {
  const [who, setWho] = useState<Visibility | null>(onlyFound ? "public" : null);
  const [help, setHelp] = useState<Found>(found ?? {});
  const [finding, setFinding] = useState(onlyFound);
  if (finding) {
    return (
      <Sheet onClose={onClose} label="Who can help people find it?">
        <h2 className="font-serif text-[25px] leading-tight">Who can help people find it?</h2>
        <FoundQuestions value={help} onChange={setHelp} />
        <p className="mt-3.5 text-[13.5px] text-muted-foreground">Your answers are for everything you post for everyone. You can change them in Settings.</p>
        <div className="mt-4 flex gap-2">
          {!onlyFound && (
            <Button type="button" size="lg" variant="secondary" onClick={() => setFinding(false)}>
              Back
            </Button>
          )}
          <Button type="button" size="lg" className="flex-1" disabled={!foundDone(help)} onClick={() => onAnswer("public", help)}>
            Post
          </Button>
        </div>
      </Sheet>
    );
  }
  const next = who === "public" && found !== null;
  const choice = (value: Visibility, title: string, text: string) => (
    <label className="cursor-pointer rounded-(--r-media) border border-input bg-card px-4 py-3 transition-colors hover:bg-muted has-[:checked]:border-highlight has-[:checked]:bg-tile has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-highlight">
      <input type="radio" name="first-audience" value={value} checked={who === value} onChange={() => setWho(value)} className="sr-only" />
      <span className="block text-[15px] font-semibold">{title}</span>
      <span className="mt-0.5 block text-[13.5px] text-muted-foreground">{text}</span>
    </label>
  );
  return (
    <Sheet onClose={onClose} label="Who can see your first post?">
      <fieldset>
        <legend className="font-serif text-[25px] leading-tight">Who can see your first post?</legend>
        <div className="mt-4 grid gap-2.5">
          {choice("public", "Everyone", found ? "Anyone can read it on your page. Next, you choose if search engines and AI assistants can show it too." : "Anyone can read it on your page.")}
          {choice("private", "Only followers", FOLLOWERS)}
        </div>
      </fieldset>
      <p className="mt-3.5 text-[13.5px] text-muted-foreground">We&rsquo;ll remember your answer. You can change it for any post.</p>
      <Button type="button" size="lg" className="mt-4 w-full" disabled={who === null} onClick={() => (next ? setFinding(true) : who && onAnswer(who, null))}>
        {next ? "Next" : "Post"}
      </Button>
    </Sheet>
  );
}
