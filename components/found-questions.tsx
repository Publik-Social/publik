"use client";

import type { Found } from "@/lib/found";

const ASK: { key: keyof Found; title: string; text: string }[] = [
  { key: "search", title: "Let search engines show your page?", text: "Google and others can show what you post for everyone. Google may also use it in its AI answers." },
  { key: "ai", title: "Let AI assistants use your posts in answers?", text: "Assistants like ChatGPT and Claude can quote and link to what you post for everyone." },
];

export const foundDone = (found: Found): boolean => found.search !== undefined && found.ai !== undefined;

/** Two questions with an equal Yes and No, neither picked in advance (lib/found). */
export function FoundQuestions({ value, onChange }: { value: Found; onChange: (next: Found) => void }) {
  return (
    <div className="mt-4 divide-y border-y">
      {ASK.map((q) => (
        <fieldset key={q.key} className="py-3.5">
          <legend className="float-left w-full text-[15px] font-semibold">{q.title}</legend>
          <p className="clear-both pt-0.5 text-[13.5px] text-muted-foreground">{q.text}</p>
          <div className="mt-2.5 grid grid-cols-2 gap-2">
            {([["Yes", true], ["No", false]] as const).map(([label, yes]) => (
              <label
                key={label}
                className="flex h-10 cursor-pointer items-center justify-center rounded-lg border border-input bg-card text-[14.5px] font-medium transition-colors hover:bg-muted has-[:checked]:border-highlight has-[:checked]:bg-tile has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-highlight"
              >
                <input type="radio" name={`found-${q.key}`} checked={value[q.key] === yes} onChange={() => onChange({ ...value, [q.key]: yes })} className="sr-only" />
                {label}
              </label>
            ))}
          </div>
        </fieldset>
      ))}
    </div>
  );
}
