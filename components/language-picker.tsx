"use client";

import { Languages } from "lucide-react";
import { LANGUAGES, languageName } from "@/lib/language-list";

/**
 * What this post is written in. A quiet chip next to the audience chip;
 * a tap opens the phone's own list. Her languages (Settings, "Languages
 * I read") come first, then every other language A to Z.
 */
export function LanguagePicker({
  value,
  onChange,
  mine = [],
}: {
  value: string | null;
  onChange: (code: string) => void;
  /** her reading languages, in her order */
  mine?: string[];
}) {
  const yours = mine.map((c) => LANGUAGES.find((l) => l.code === c)).filter((l) => l != null);
  const rest = LANGUAGES.filter((l) => !mine.includes(l.code)).sort((a, b) => a.english.localeCompare(b.english));
  const label = languageName(value) ?? "Language";
  return (
    <label
      title="The language you're writing in. Readers' apps use it to filter and translate."
      className="relative flex h-9 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 text-[13.5px] font-medium text-ink-2 transition-colors hover:bg-muted hover:text-foreground has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring"
    >
      <Languages className="size-[14px]" strokeWidth={1.6} aria-hidden />
      <span>{label}</span>
      <select
        aria-label={`Written in: ${label}. Change language.`}
        value={value ?? ""}
        onChange={(e) => e.target.value && onChange(e.target.value)}
        className="absolute inset-0 cursor-pointer appearance-none opacity-0"
      >
        {!value && <option value="">Choose a language</option>}
        {yours.length > 0 && (
          <optgroup label="Your languages">
            {yours.map((l) => (
              <option key={l.code} value={l.code}>
                {l.name}
              </option>
            ))}
          </optgroup>
        )}
        <optgroup label={yours.length > 0 ? "All languages" : "Languages"}>
          {rest.map((l) => (
            <option key={l.code} value={l.code}>
              {l.name === l.english ? l.name : `${l.name} (${l.english})`}
            </option>
          ))}
        </optgroup>
      </select>
    </label>
  );
}
