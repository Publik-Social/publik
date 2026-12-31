"use client";

import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { X } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { rowHelp, rowTitle } from "@/components/setting-parts";
import { SwitchTrack } from "@/components/switch-row";
import { LANGUAGES, languageName } from "@/lib/language-list";

type Save<T> = (value: T) => Promise<{ ok: boolean }>;
type State = "idle" | "saved" | "failed";

/** A value that saves the moment it changes, and goes back if that fails. */
function useInstant<T>(initial: T, save: Save<T>) {
  const [value, setValue] = useState(initial);
  const [state, setState] = useState<State>("idle");
  const [pending, start] = useTransition();
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const change = (next: T) => {
    const before = value;
    setValue(next);
    setState("idle");
    clearTimeout(timer.current);
    start(async () => {
      const { ok } = await save(next).catch(() => ({ ok: false }));
      if (!ok) setValue(before);
      setState(ok ? "saved" : "failed");
      if (ok) timer.current = setTimeout(() => setState("idle"), 2000);
    });
  };
  return { value, change, state, pending };
}

/** "Saved" beside the control, or what to do when it didn't. */
function SaveState({ state }: { state: State }) {
  return (
    <span role="status" className={`text-xs ${state === "failed" ? "font-medium text-destructive" : "text-muted-foreground"}`}>
      {state === "saved" ? "Saved" : state === "failed" ? "That didn’t save. Try again." : ""}
    </span>
  );
}

/** An on/off row. The whole row is the target. `confirmOff` is asked in place before it goes off. */
export function InstantSwitch({
  title,
  help,
  helpOn,
  initial,
  save,
  confirmOff,
}: {
  title: string;
  help: string;
  /** another line while it's on */
  helpOn?: string;
  initial: boolean;
  save: Save<boolean>;
  confirmOff?: { text: string; yes: string; no: string };
}) {
  const { value, change, state, pending } = useInstant(initial, save);
  const [asking, setAsking] = useState(false);
  return (
    <div className="py-3.5">
      <label className="flex min-h-8 cursor-pointer items-start justify-between gap-6">
        <span className="min-w-0">
          <span className={rowTitle}>{title}</span>
          <span className={rowHelp}>{value && helpOn ? helpOn : help}</span>
          <SaveState state={state} />
        </span>
        <input
          type="checkbox"
          role="switch"
          checked={value}
          disabled={pending}
          onChange={(e) => {
            if (!e.target.checked && confirmOff) setAsking(true);
            else change(e.target.checked);
          }}
          className="peer sr-only"
        />
        <SwitchTrack />
      </label>
      {asking && confirmOff && (
        <Ask
          text={confirmOff.text}
          yes={confirmOff.yes}
          no={confirmOff.no}
          onYes={() => {
            setAsking(false);
            change(false);
          }}
          onNo={() => setAsking(false)}
        />
      )}
    </div>
  );
}

/** A question that opens in place, under the control it is about. */
export function Ask({ title, text, yes, no, onYes, onNo }: { title?: string; text: string; yes: string; no: string; onYes: () => void; onNo: () => void }) {
  return (
    <div role="alertdialog" aria-label={title ?? text} className="mt-3 rounded-(--r-media) border bg-card px-4 py-4">
      {title && <p className="text-sm font-medium">{title}</p>}
      <p className="mt-0.5 text-sm text-ink-2">{text}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button type="button" size="sm" autoFocus onClick={onYes}>
          {yes}
        </Button>
        <Button type="button" size="sm" variant="secondary" onClick={onNo}>
          {no}
        </Button>
      </div>
    </div>
  );
}

/** One of two or three: on the right on a computer, under its words and full width on a phone. */
export function InstantChoice<T extends string>({
  title,
  help,
  options,
  initial,
  save,
}: {
  title: string;
  /** one line for both, or one for each */
  help?: string | Record<T, string>;
  options: [T, string][];
  initial: T;
  save: Save<T>;
}) {
  const { value, change, state, pending } = useInstant<T>(initial, save);
  const line = typeof help === "string" ? help : help?.[value];
  return (
    <div className="flex items-start justify-between gap-x-6 gap-y-3 py-3.5 max-sm:flex-col max-sm:items-stretch">
      <div className="min-w-0">
        <span className={rowTitle}>{title}</span>
        {line && <span className={rowHelp}>{line}</span>}
        <SaveState state={state} />
      </div>
      <div role="radiogroup" aria-label={title} className={`grid shrink-0 rounded-lg bg-muted p-[3px] ${options.length === 3 ? "grid-cols-3" : "grid-cols-2"}`}>
        {options.map(([v, label]) => (
          <label
            key={v}
            className={`flex h-11 cursor-pointer items-center justify-center rounded-[9px] px-3.5 text-[13.5px] font-medium whitespace-nowrap transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring sm:h-[34px] ${
              value === v ? "bg-card text-foreground ring-1 ring-border" : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <input type="radio" name={title} value={v} checked={value === v} disabled={pending} onChange={() => change(v)} className="sr-only" />
            {label}
          </label>
        ))}
      </div>
    </div>
  );
}

/**
 * The languages she reads, as removable chips plus an "Add" list. Posts
 * labelled with any other language stay out of her feed; posts with no
 * label always show. They also come first in the composer's language list.
 */
export function ReadLanguages({ initial, save }: { initial: string[]; save: Save<string[]> }) {
  const { value, change, state } = useInstant(initial, save);
  const others = LANGUAGES.filter((l) => !value.includes(l.code)).sort((a, b) => a.english.localeCompare(b.english));
  return (
    <div className="py-3.5">
      <span className={rowTitle}>Languages you read</span>
      <span className={rowHelp}>
        {value.length === 0
          ? "Every language shows in your feed. Add the ones you read to hide the rest."
          : "Posts in other languages stay out of your feed. Posts that don’t say their language always show."}
      </span>
      <SaveState state={state} />
      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
        {value.map((code) => (
          <span key={code} className="flex h-8 items-center gap-1 rounded-lg bg-muted pr-1 pl-3 text-[13.5px] font-medium">
            {languageName(code)}
            <button
              type="button"
              aria-label={`Remove ${languageName(code)}`}
              onClick={() => change(value.filter((c) => c !== code))}
              className="flex size-6 items-center justify-center rounded-md text-muted-foreground hover:bg-background hover:text-foreground"
            >
              <X className="size-3.5" />
            </button>
          </span>
        ))}
        <label className={buttonVariants({ variant: "secondary", size: "sm", className: "relative cursor-pointer has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/35" })}>
          Add a language
          <select
            aria-label="Add a language you read"
            value=""
            onChange={(e) => e.target.value && change([...value, e.target.value])}
            className="absolute inset-0 cursor-pointer appearance-none opacity-0"
          >
            <option value="">Add a language</option>
            {others.map((l) => (
              <option key={l.code} value={l.code}>
                {l.name === l.english ? l.name : `${l.name} (${l.english})`}
              </option>
            ))}
          </select>
        </label>
      </div>
    </div>
  );
}

/**
 * "Unsaved changes", with Discard and Save. Typed words and pictures wait
 * for this; it stays in view at the bottom of the column and takes the
 * pill's place on phones (globals.css). Without `onSave`, Save submits the
 * form it stands in.
 */
export function SaveBar({ onDiscard, onSave, saving = false, blocked = false }: { onDiscard: () => void; onSave?: () => void; saving?: boolean; blocked?: boolean }) {
  const { pending } = useFormStatus();
  const busy = saving || pending;
  return (
    <div
      data-save-bar
      className="z-50 flex h-[60px] items-center gap-2 rounded-(--r-media) border bg-card pr-3 pl-4 shadow-[0_8px_24px_-12px_rgb(15_29_54/0.35)] max-lg:fixed max-lg:inset-x-3 max-lg:bottom-[calc(10px+env(safe-area-inset-bottom))] lg:sticky lg:bottom-4"
    >
      <span role="status" className="min-w-0 flex-1 truncate text-sm font-medium">
        Unsaved changes
      </span>
      <Button type="button" variant="ghost" onClick={onDiscard} disabled={busy}>
        Discard
      </Button>
      <Button type={onSave ? "button" : "submit"} onClick={onSave} disabled={busy || blocked}>
        {busy ? "Saving…" : "Save"}
      </Button>
    </div>
  );
}

/** A plain form whose save bar comes up when something in it changes. Give it a new `key` when the saved values change. */
export function SaveForm({ action, children, className = "" }: { action: (form: FormData) => void | Promise<void>; children: ReactNode; className?: string }) {
  const [dirty, setDirty] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  return (
    <form ref={form} action={action} onInput={() => setDirty(true)} className={`flex flex-col gap-5 ${className}`}>
      {children}
      {dirty && (
        <SaveBar
          onDiscard={() => {
            form.current?.reset();
            setDirty(false);
          }}
        />
      )}
    </form>
  );
}
