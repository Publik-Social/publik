"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Message } from "@/components/setting-parts";
import { Button } from "@/components/ui/button";

type Result = { apple: number; gift: number; known: number };

const ERRORS: Record<string, string> = {
  "no-list": "That file doesn’t say who pays. Download the list of paid subscribers from Substack, and pick the .csv file here.",
  "too-large": "That file is too large: there isn’t room for it on the server.",
  first: "Bring over the readers who pay by card first.",
  login: "You’re signed out. Log in and try again.",
};
const n = (count: number) => count.toLocaleString("en-GB");

/** Substack's own list of paid subscribers: it knows about those who aren't in Stripe. */
export function ListForm({ again }: { again: boolean }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);

  async function send(file: File) {
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const res = await fetch("/api/support/substack-list", { method: "POST", body: file, headers: { "Content-Type": "application/octet-stream" } });
      const answer = (await res.json().catch(() => ({}))) as Result & { error?: string };
      if (res.ok) {
        setResult(answer);
        router.refresh();
      } else setError(ERRORS[answer.error ?? ""] ?? "Something went wrong with the file. Try again.");
    } catch {
      setError("The upload stopped. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col items-start gap-3">
      <input
        ref={input}
        type="file"
        accept=".csv,.zip,text/csv,application/zip"
        aria-label="List of paid subscribers"
        className="sr-only"
        tabIndex={-1}
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) void send(file);
        }}
      />
      <Button type="button" variant="secondary" disabled={busy} onClick={() => input.current?.click()}>
        {busy ? "Reading the list…" : again ? "Choose a newer list" : "Choose the list"}
      </Button>
      {error && <Message bad>{error}</Message>}
      {result && (
        <Message>
          {result.apple + result.gift === 0
            ? "Everyone on that list who still pays is already here."
            : `${n(result.apple)} who probably pay in the iPhone app, and ${n(result.gift)} who read for free. They can read here until their time at Substack ends.`}
        </Message>
      )}
    </div>
  );
}
