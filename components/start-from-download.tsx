"use client";

import { useRef, useState } from "react";
import { useSetupCode } from "@/components/setup-code";
import { buttonVariants } from "@/components/ui/button";
import { fieldClass } from "@/components/ui/input";

const ERRORS: Record<string, string> = {
  "not-a-download": "That file isn't a Publik download. Pick the .tar file you got from Download everything.",
  "no-database": "That download has no database in it. Pick the .tar file you got from Download everything.",
  "too-large": "There isn't room for that download here.",
  code: "That setup code isn't right. Try copying and pasting it.",
  wait: "Too many wrong tries. Wait 15 minutes to an hour, then try again.",
  taken: "This Publik has already been set up.",
};

/**
 * Setup screen: load a "Download everything" file instead of starting empty.
 * Sends the file itself as the request body (app/api/import), so a large
 * download isn't held in memory.
 */
export function StartFromDownload({ codeRequired }: { codeRequired: boolean }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  // the link in the email may have brought it; typed is for when it didn't, or it was wrong
  const brought = useSetupCode();
  const [askCode, setAskCode] = useState(false);
  const codeRef = useRef<HTMLInputElement>(null);

  async function start() {
    const file = fileRef.current?.files?.[0];
    if (!file) return setError("Pick the file first.");
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/import", {
        method: "POST",
        body: file,
        headers: { "Content-Type": "application/x-tar", "x-setup-code": codeRef.current?.value ?? brought },
      });
      const result = (await res.json().catch(() => ({}))) as { next?: string; error?: string };
      if (res.ok && result.next) return window.location.assign(result.next);
      if (result.error === "code") setAskCode(true);
      setError(ERRORS[result.error ?? ""] ?? "Something went wrong loading the file. Try again.");
    } catch {
      setError("The upload stopped. Check your connection and try again.");
    }
    setBusy(false);
  }

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="w-fit cursor-pointer text-foreground underline underline-offset-4">
        Moving from another Publik?
      </button>
    );
  }

  return (
    <div className="surface flex w-full flex-col gap-3 p-6">
      <p className="text-sm font-medium text-foreground">Start from a download</p>
      <p className="text-xs text-muted-foreground">
        Pick the file you got from Download everything on your old Publik. Your posts, photos, followers and password come
        with it. Large files can take a few minutes.
      </p>
      {error && <p className="rounded-xl bg-destructive/10 px-3 py-2.5 text-sm text-destructive">{error}</p>}
      {codeRequired && (!brought || askCode) && (
        <label className="text-foreground flex flex-col gap-1.5 text-sm font-medium">
          Setup code
          <input
            ref={codeRef}
            autoComplete="off"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            className={`${fieldClass} h-11 px-3.5`}
          />
        </label>
      )}
      <input ref={fileRef} type="file" accept=".tar,application/x-tar" disabled={busy} className="text-sm" aria-label="Download file" />
      <button
        type="button"
        onClick={start}
        disabled={busy}
        className={buttonVariants({ variant: "secondary", size: "lg" })}
      >
        {busy ? "Loading your Publik…" : "Load this download"}
      </button>
    </div>
  );
}
