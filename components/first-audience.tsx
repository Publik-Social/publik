"use client";

import { useState } from "react";
import { Sheet } from "@/components/sheet";
import { Button } from "@/components/ui/button";
import type { Visibility } from "@/lib/privacy";

const CHOICES: { value: Visibility; title: string; text: string }[] = [
  { value: "public", title: "Everyone", text: "It’s on your page, for anyone who visits or gets the link." },
  {
    value: "private",
    title: "Only followers",
    text: "Nobody follows you yet, so for now only you can see it. People who follow you later won’t get it.",
  },
];

/** Asked once, at the first post: who can see it. Nothing is picked for her. */
export function FirstAudience({ onAnswer, onClose }: { onAnswer: (who: Visibility) => void; onClose: () => void }) {
  const [who, setWho] = useState<Visibility | null>(null);
  return (
    <Sheet onClose={onClose} label="Who can see your first post?">
      <fieldset>
        <legend className="font-serif text-[25px] leading-tight">Who can see your first post?</legend>
        <div className="mt-4 grid gap-2.5">
          {CHOICES.map((c) => (
            <label
              key={c.value}
              className="cursor-pointer rounded-(--r-media) border border-input bg-card px-4 py-3 transition-colors hover:bg-muted has-[:checked]:border-highlight has-[:checked]:bg-tile has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-highlight"
            >
              <input type="radio" name="first-audience" value={c.value} checked={who === c.value} onChange={() => setWho(c.value)} className="sr-only" />
              <span className="block text-[15px] font-semibold">{c.title}</span>
              <span className="mt-0.5 block text-[13.5px] text-muted-foreground">{c.text}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <p className="mt-3.5 text-[13.5px] text-muted-foreground">We&rsquo;ll remember your answer. You can change it for any post.</p>
      <Button type="button" size="lg" className="mt-4 w-full" disabled={who === null} onClick={() => who && onAnswer(who)}>
        Post
      </Button>
    </Sheet>
  );
}
