"use client";

import { useRef, useState } from "react";

const ERRORS: Record<string, string> = {
  "not-a-download": "That file isn't a Publik download. Pick the .tar file you got from Download everything.",
  "no-database": "That download has no database in it. Pick the .tar file you got from Download everything.",
  code: "That setup code isn't right.",
  wait: "Too many wrong tries. Wait 15 minutes, then try again.",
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
        headers: { "Content-Type": "application/x-tar", "x-setup-code": codeRef.current?.value ?? "" },
      });
      const result = (await res.json().catch(() => ({}))) as { next?: string; error?: string };
      if (res.ok && result.next) return window.location.assign(result.next);
      setError(ERRORS[result.error ?? ""] ?? "Something went wrong loading the file. Try again.");
    } catch {
      setError("The upload stopped. Check your connection and try again.");
    }
    setBusy(false);
  }

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground">
        Moving from another Publik? Start from a download
      </button>
    );
  }

  return (
    <div className="flex flex-col gap-3 border-t pt-5">
      <p className="text-sm font-medium">Start from a download</p>
      <p className="text-xs text-muted-foreground">
        Pick the file you got from Download everything on your old Publik. Your posts, photos, followers and password come
        with it. Large files can take a few minutes.
      </p>
      {error && <p className="rounded-xl bg-destructive/10 px-3 py-2.5 text-sm text-destructive">{error}</p>}
      {codeRequired && (
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          Setup code
          <input
            ref={codeRef}
            autoComplete="off"
            className="h-11 w-full rounded-lg border border-input bg-transparent px-4 text-[16px] outline-none focus:border-ring focus:ring-3 focus:ring-ring/30 sm:text-[15px]"
          />
        </label>
      )}
      <input ref={fileRef} type="file" accept=".tar,application/x-tar" disabled={busy} className="text-sm" aria-label="Download file" />
      <button
        type="button"
        onClick={start}
        disabled={busy}
        className="h-11 rounded-lg border border-foreground text-sm font-medium transition-colors hover:bg-muted disabled:opacity-60"
      >
        {busy ? "Loading your Publik…" : "Load this download"}
      </button>
    </div>
  );
}
