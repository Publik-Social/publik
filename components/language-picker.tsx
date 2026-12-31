"use client";

import { ChevronDown, Languages } from "lucide-react";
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
  soft = false,
}: {
  value: string | null;
  onChange: (code: string) => void;
  /** her reading languages, in her order */
  mine?: string[];
  /** on a tint and with an arrow, as in the post box */
  soft?: boolean;
}) {
  const yours = mine.map((c) => LANGUAGES.find((l) => l.code === c)).filter((l) => l != null);
  const rest = LANGUAGES.filter((l) => !mine.includes(l.code)).sort((a, b) => a.english.localeCompare(b.english));
  const label = languageName(value) ?? "Language";
  return (
    <label
      title="The language you're writing in. Your followers' apps use it to filter and translate."
      className={`relative flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 text-[13.5px] font-medium text-ink-2 transition-colors hover:text-foreground has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring ${soft ? "bg-tonal hover:bg-tonal-hover" : "hover:bg-muted"}`}
    >
      <Languages className="size-[14px]" strokeWidth={1.6} aria-hidden />
      <span>{label}</span>
      {soft && <ChevronDown className="size-3.5 opacity-70" strokeWidth={2} aria-hidden />}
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
