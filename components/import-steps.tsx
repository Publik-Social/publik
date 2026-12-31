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
import { isSlim, slim } from "@/lib/importing/slim";

const ERRORS: Record<string, string> = {
  "not-substack": "That isn’t a Substack export. Pick the .zip file you downloaded from Substack, without opening it first.",
  "not-ghost": "That isn’t a Ghost export. Pick the .zip you downloaded from Ghost. If it was opened into a folder, compress the folder first.",
  "not-wordpress": "That isn’t a WordPress export. Pick the .xml or .zip file you downloaded under Tools, then Export.",
  "not-instagram": "That isn’t an Instagram export with your posts in it. Pick the .zip you downloaded from Instagram. If it gave you several files, pick them all at once.",
  "instagram-pages": "That is the version of your Instagram export made for looking at. Ask Instagram for a new one, and choose JSON as the format.",
  "not-mastodon": "That isn’t a Mastodon archive. Pick the file you downloaded from Mastodon, without opening it first.",
  "not-x": "That isn’t an X archive with your posts in it. Pick the .zip you downloaded from X. If it was opened into a folder, compress the folder first.",
  "not-facebook": "That isn’t a Facebook export with your posts in it. Pick the .zip you downloaded from Facebook. If it gave you several files, pick them all at once.",
  "facebook-pages": "That is the version of your Facebook export made for looking at. Ask Facebook for a new one, and choose JSON as the format.",
  nothing: "There is nothing to import in that file.",
  "too-large": "That file is too large: there isn’t room for it on the server.",
  busy: "Another import is still going. Wait until it’s done.",
  login: "You’re signed out. Log in and try again.",
};

const ACCEPT: Record<Source, string> = {
  substack: ".zip,application/zip",
  ghost: ".zip,.json,application/zip,application/json",
  wordpress: ".xml,.zip,application/xml,text/xml,application/zip",
  mastodon: ".zip,.gz,.tgz,application/zip,application/gzip",
  instagram: ".zip,application/zip",
  x: ".zip,application/zip",
  facebook: ".zip,application/zip",
};

const megabytes = (files: File[]) => `${Math.max(1, Math.round(files.reduce((n, f) => n + f.size, 0) / 1024 ** 2)).toLocaleString("en-GB")} MB`;

/** Sends the file itself as the request body, so a large one isn't held in memory. */
export function ChooseFile({ from, name }: { from: Source; name: string }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [opening, open] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [archived, setArchived] = useState(false);

  async function send(chosen: File[]) {
    setBusy(true);
    setError(null);
    try {
      // the import's own files are a small part of these exports: the rest stays on her computer
      const smaller = isSlim(from) ? await slim(from, chosen, archived) : null;
      if (typeof smaller === "string") {
        setError(ERRORS[smaller]);
        setBusy(false);
        return;
      }
      const files = smaller ?? chosen;
      const query = new URLSearchParams({ from, ...(archived && { archived: "1" }) });
      let res: Response;
      let result: { id?: string; part?: string; error?: string; room?: string };
      let left = files.length;
      do {
        left--;
        res = await fetch(`/api/imports?${query}${left ? "&more=1" : ""}`, { method: "POST", body: files[files.length - 1 - left], headers: { "Content-Type": "application/octet-stream" } });
        result = (await res.json().catch(() => ({}))) as typeof result;
        if (result.part) query.append("with", result.part);
      } while (left && res.ok);
      if (res.ok && result.id) open(() => router.push(`/settings/import?id=${result.id}`));
      else if (result.error === "too-large" && result.room) setError(`There isn’t room for it on the server: what we need from the file is ${megabytes(files)}, and there is room for ${result.room}. Make room under Storage first.`);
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
      {from === "instagram" && (
        <label className="mb-4 flex max-w-[480px] cursor-pointer items-start gap-2.5">
          <input type="checkbox" checked={archived} disabled={waiting} onChange={(e) => setArchived(e.target.checked)} className="mt-0.5 size-4 shrink-0 accent-[var(--action)]" />
          <span>
            <span className={rowTitle}>Include archived posts</span>
            <span className={rowHelp}>Only you can see them here, under Manage. You can publish the ones you want afterwards</span>
          </span>
        </label>
      )}
      <label className={buttonVariants({ className: `relative cursor-pointer has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/35 ${waiting ? "pointer-events-none opacity-45" : ""}` })}>
        <span role="status">{waiting ? "Uploading and reading your file…" : "Choose file"}</span>
        <input
          ref={input}
          type="file"
          multiple={from === "instagram" || from === "facebook"}
          accept={ACCEPT[from]}
          aria-label={name}
          disabled={waiting}
          className="absolute inset-0 cursor-pointer opacity-0"
          onChange={(e) => {
            const files = [...(e.target.files ?? [])];
            e.target.value = ""; // the same file can be picked again
            if (files.length) void send(files);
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
  audience = "public",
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
  /** chosen from the start; null leaves it to her, because the file doesn't say who could see them */
  audience?: "public" | "private" | null;
  /** where it was open to everyone */
  was: string;
  /** "essays" or "posts" */
  things: string;
  /** how many posts have their pictures behind a warning */
  hidden: number;
  /** the old site's address, as far as the file tells */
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
              <span className={rowTitle}>Who can {was === "Instagram" ? "see your" : "read your public"} {things}</span>
              <span className={rowHelp}>{was === "Instagram" ? "Choose your followers if your Instagram is private, or if you posted to close friends: the file doesn’t say which posts those were" : was === "X" ? "Choose your followers if your posts on X were protected: the file doesn’t say" : "You can change this later for each one"}</span>
            </legend>
            <div className="mt-3 grid gap-2.5 text-sm">
              {([["public", was === "Instagram" ? "Everyone" : `Everyone, as on ${was}`], ["private", "Followers"]] as const).map(([value, text]) => (
                <label key={value} className="flex min-h-8 cursor-pointer items-center gap-2.5">
                  <input type="radio" name="audience" value={value} required defaultChecked={value === audience} className="size-4 accent-[var(--action)]" />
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
              <span className={rowTitle}>{was === "X" ? "Bring pictures marked as sensitive" : "Bring pictures you had behind a warning"}</span>
              <span className={rowHelp}>
                {hidden.toLocaleString("en-GB")} {hidden === 1 ? "post has" : "posts have"} them. Here the pictures would show right away{was === "X" ? "" : ", with the warning as the first line"}
              </span>
            </span>
          </label>
        )}
        <Row title="Written in" help={was === "Mastodon" || was === "X" ? "For posts that don’t say so themselves" : "Your followers’ apps use it to filter and translate"}>
          <input type="hidden" name="language" value={written ?? ""} />
          <LanguagePicker value={written} onChange={setWritten} mine={mine} />
        </Row>
        {site && (
          <div className="py-3.5">
            <label htmlFor="import-site" className={rowTitle}>
              Your Ghost site&rsquo;s address
            </label>
            <span className={rowHelp}>{site === "needed" ? "The pictures are copied from there, and links between your essays will point to the copies here" : "Links between your essays will point to the copies here"}</span>
            <Input id="import-site" name="host" defaultValue={host ?? ""} required={site === "needed"} placeholder="maja.ghost.io" autoCapitalize="none" autoCorrect="off" spellCheck={false} className="mt-2.5 max-w-[320px]" />
          </div>
        )}
        {host && !site && (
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
