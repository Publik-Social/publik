"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { undoImportAction } from "@/app/settings/import/actions";
import { LanguagePicker } from "@/components/language-picker";
import { Row, rowHelp, rowTitle } from "@/components/setting-parts";
import { Ask } from "@/components/setting-controls";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Source } from "@/lib/importing/imports";

const ERRORS: Record<string, string> = {
  "not-substack": "That isn’t a Substack export. Pick the .zip file you downloaded from Substack, without opening it first.",
  "not-ghost": "That isn’t a Ghost export. Pick the file you downloaded from Ghost, without opening it first.",
  "not-mastodon": "That isn’t a Mastodon archive. Pick the file you downloaded from Mastodon, without opening it first.",
  nothing: "There is nothing to import in that file.",
  "too-large": "That file is too large: there isn’t room for it on the server.",
  busy: "Another import is still going. Wait until it’s done.",
  login: "You’re signed out. Log in and try again.",
};

const ACCEPT: Record<Source, string> = {
  substack: ".zip,application/zip",
  ghost: ".zip,.json,application/zip,application/json",
  mastodon: ".zip,.gz,.tgz,application/zip,application/gzip",
};

/** Sends the file itself as the request body, so a large one isn't held in memory. */
export function ChooseFile({ from, name }: { from: Source; name: string }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [opening, open] = useTransition();
  const [error, setError] = useState<string | null>(null);

  async function send(file: File) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/imports?from=${from}`, { method: "POST", body: file, headers: { "Content-Type": "application/octet-stream" } });
      const result = (await res.json().catch(() => ({}))) as { id?: string; error?: string };
      if (res.ok && result.id) open(() => router.push(`/settings/import?id=${result.id}`));
      else setError(ERRORS[result.error ?? ""] ?? "Something went wrong with the file. Try again.");
    } catch {
      setError("The upload stopped. Check your connection and try again.");
    }
    setBusy(false);
  }

  const waiting = busy || opening;
  return (
    <>
      {error && (
        <p role="alert" className="mb-3 rounded-lg bg-destructive/10 px-3.5 py-3 text-sm text-destructive">
          {error}
        </p>
      )}
      <label className={buttonVariants({ className: `relative cursor-pointer has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/35 ${waiting ? "pointer-events-none opacity-45" : ""}` })}>
        <span role="status">{waiting ? "Uploading and reading your file…" : "Choose file"}</span>
        <input
          ref={input}
          type="file"
          accept={ACCEPT[from]}
          aria-label={name}
          disabled={waiting}
          className="absolute inset-0 cursor-pointer opacity-0"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = ""; // the same file can be picked again
            if (file) void send(file);
          }}
        />
      </label>
    </>
  );
}

/** The choices before an import, and the button that starts it. */
export function ImportOptions({
  start,
  cancel,
  label,
  askAudience,
  was,
  things,
  hidden,
  host,
  site,
  language,
  mine,
}: {
  start: (form: FormData) => Promise<void>;
  cancel: () => Promise<void>;
  label: string;
  askAudience: boolean;
  /** where it was open to everyone */
  was: string;
  /** "essays" or "posts" */
  things: string;
  /** how many posts have their pictures behind a warning */
  hidden: number;
  /** the Substack's address, when its essays link to each other */
  host: string | null;
  /** ask where the Ghost site is; "needed" when its pictures are fetched from there */
  site?: "needed" | "helps";
  language: string | null;
  mine: string[];
}) {
  const [written, setWritten] = useState(language);
  const [pending, begin] = useTransition();
  return (
    <form action={(form) => begin(() => start(form))} className="flex flex-col gap-5">
      <div className="divide-y border-b">
        {askAudience && (
          <fieldset className="py-3.5">
            <legend className="contents">
              <span className={rowTitle}>Who can read your public {things}</span>
              <span className={rowHelp}>You can change this later for each one</span>
            </legend>
            <div className="mt-3 grid gap-2.5 text-sm">
              {([["public", `Everyone, as on ${was}`], ["private", "Only your followers"]] as const).map(([value, text]) => (
                <label key={value} className="flex min-h-8 cursor-pointer items-center gap-2.5">
                  <input type="radio" name="audience" value={value} defaultChecked={value === "public"} className="size-4 accent-[var(--action)]" />
                  {text}
                </label>
              ))}
            </div>
          </fieldset>
        )}
        {hidden > 0 && (
          <label className="flex cursor-pointer items-start gap-2.5 py-3.5">
            <input type="checkbox" name="hidden" className="mt-0.5 size-4 shrink-0 accent-[var(--action)]" />
            <span>
              <span className={rowTitle}>Bring pictures you had behind a warning</span>
              <span className={rowHelp}>
                {hidden.toLocaleString("en-GB")} {hidden === 1 ? "post has" : "posts have"} them. Here the pictures would show right away, with the warning as the first line
              </span>
            </span>
          </label>
        )}
        <Row title="Written in" help={was === "Mastodon" ? "For posts that don’t say so themselves" : "Readers’ apps use it to filter and translate"}>
          <input type="hidden" name="language" value={written ?? ""} />
          <LanguagePicker value={written} onChange={setWritten} mine={mine} />
        </Row>
        {site && (
          <div className="py-3.5">
            <label htmlFor="import-site" className={rowTitle}>
              Your Ghost site&rsquo;s address
            </label>
            <span className={rowHelp}>{site === "needed" ? "The pictures are copied from there, and links between your essays will point to the copies here" : "Links between your essays will point to the copies here"}</span>
            <Input id="import-site" name="host" required={site === "needed"} placeholder="maja.ghost.io" autoCapitalize="none" autoCorrect="off" spellCheck={false} className="mt-2.5 max-w-[320px]" />
          </div>
        )}
        {host && (
          <div className="py-3.5">
            <label htmlFor="import-host" className={rowTitle}>
              Your Substack&rsquo;s address
            </label>
            <span className={rowHelp}>Links between your essays will point to the copies here</span>
            <Input id="import-host" name="host" defaultValue={host} autoCapitalize="none" autoCorrect="off" spellCheck={false} className="mt-2.5 max-w-[320px]" />
          </div>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? "Starting…" : label}
        </Button>
        <Button type="button" variant="ghost" disabled={pending} onClick={() => begin(() => cancel())}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

/** Reads the page again every other second while an import is going. */
export function KeepLooking() {
  const router = useRouter();
  useEffect(() => {
    const timer = setInterval(() => router.refresh(), 2000);
    return () => clearInterval(timer);
  }, [router]);
  return null;
}

export function UndoImport({ id }: { id: string }) {
  const [asking, setAsking] = useState(false);
  const [pending, begin] = useTransition();
  if (!asking || pending) {
    return (
      <Button type="button" variant="secondary" disabled={pending} onClick={() => setAsking(true)}>
        {pending ? "Undoing…" : "Undo import"}
      </Button>
    );
  }
  return (
    <div className="w-full">
      <Ask
        title="Undo this import?"
        text="Everything it added is deleted, with its pictures and any changes you made here. Drafts you have published since then stay."
        yes="Undo import"
        no="Keep them"
        onYes={() => begin(() => undoImportAction(id))}
        onNo={() => setAsking(false)}
      />
    </div>
  );
}
