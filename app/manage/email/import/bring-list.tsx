"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { undoReaderListAction } from "@/app/actions";
import { Message, Row } from "@/components/setting-parts";
import { Button, buttonVariants } from "@/components/ui/button";

type Found = { fresh: number; here: number; left: number; unreadable: number };
type Added = { at: string; added: number };

const ERRORS: Record<string, string> = {
  "no-list": "We couldn’t find any email addresses in that file. Pick a CSV file with a column called “email”, or the .zip from Substack.",
  "too-large": "That file is too large: there isn’t room for it on the server.",
  login: "You’re signed out. Log in and try again.",
};

const count = (n: number) => n.toLocaleString("en-GB");
const readers = (n: number) => `${count(n)} ${n === 1 ? "reader" : "readers"}`;

/** Pick a file, see what's in it, then add it. The file stays in the browser in between. */
export function BringList({ readers: already, left }: { readers: number; left: number | null }) {
  const file = useRef<File>(null);
  const [found, setFound] = useState<Found | null>(null);
  const [added, setAdded] = useState<Added | null>(null);
  const [undone, setUndone] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send<T>(add: boolean): Promise<T | null> {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/email/list${add ? "?add=1" : ""}`, { method: "POST", body: file.current, headers: { "Content-Type": "application/octet-stream" } });
      const result = (await res.json().catch(() => ({}))) as T & { error?: string };
      if (res.ok) return result;
      setError(ERRORS[result.error ?? ""] ?? "Something went wrong with the file. Try again.");
    } catch {
      setError("The upload stopped. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
    return null;
  }

  const problem = error && <Message bad>{error}</Message>;

  if (added) {
    return (
      <>
        <Message>{undone ? "Undone. Those readers are off your list again." : `${readers(added.added)} added. They get your next essay by email.`}</Message>
        {problem}
        <div className="flex flex-wrap gap-2">
          <Link href="/manage/email" className={buttonVariants()}>
            Done
          </Link>
          {!undone && (
            <Button
              type="button"
              variant="secondary"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                setError(null);
                if (await undoReaderListAction(added.at).catch(() => false)) setUndone(true);
                else setError("That didn’t work. Try again.");
                setBusy(false);
              }}
            >
              Undo
            </Button>
          )}
        </div>
      </>
    );
  }

  if (found) {
    const total = already + found.fresh;
    return (
      <>
        <div className="divide-y border-y">
          <Line title="New readers" help="Added to your list" n={found.fresh} always />
          <Line title="Already on your list" help="They won’t be added twice" n={found.here} />
          <Line title="Left out" help="They unsubscribed, never confirmed, or their address stopped working" n={found.left} />
          <Line title="Not an email address" help="Left out" n={found.unreadable} />
        </div>
        {left != null && found.fresh > 0 && total > left && (
          <Message>
            You&rsquo;d have {readers(total)}, and {count(left)} emails left this month. An essay only goes out when there are enough emails for everyone.
          </Message>
        )}
        {problem}
        {found.fresh > 0 && (
          <label className="flex max-w-[52ch] cursor-pointer items-start gap-3 text-sm">
            <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} className="mt-0.5 size-4 shrink-0 accent-highlight" />
            <span>These people signed up for my newsletter themselves. I haven&rsquo;t bought the list or collected the addresses some other way.</span>
          </label>
        )}
        <div className="flex flex-wrap gap-2">
          {found.fresh > 0 && (
            <Button
              type="button"
              disabled={!agreed || busy}
              onClick={async () => {
                const result = await send<Added>(true);
                if (result) setAdded(result);
              }}
            >
              {busy ? "Adding…" : `Add ${readers(found.fresh)}`}
            </Button>
          )}
          <Button
            type="button"
            variant="secondary"
            disabled={busy}
            onClick={() => {
              setFound(null);
              setAgreed(false);
              setError(null);
            }}
          >
            Choose another file
          </Button>
        </div>
      </>
    );
  }

  return (
    <>
      <dl className="grid max-w-[52ch] gap-4 text-sm">
        <div>
          <dt className="font-medium">From Substack</dt>
          <dd className="mt-0.5 text-ink-2">In your dashboard, open Settings, then Import / Export, and create a new export. Pick the .zip here without opening it.</dd>
        </div>
        <div>
          <dt className="font-medium">From anywhere else</dt>
          <dd className="mt-0.5 text-ink-2">Export your subscribers as a CSV file. Anyone the file marks as unsubscribed or bounced is left out.</dd>
        </div>
      </dl>
      {problem}
      <div>
        <label className={buttonVariants({ className: `relative cursor-pointer has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/35 ${busy ? "pointer-events-none opacity-45" : ""}` })}>
          <span role="status">{busy ? "Reading your file…" : "Choose file"}</span>
          <input
            type="file"
            accept=".csv,.txt,.zip,text/csv,application/zip"
            aria-label="List of readers"
            disabled={busy}
            className="absolute inset-0 cursor-pointer opacity-0"
            onChange={async (e) => {
              const picked = e.target.files?.[0];
              e.target.value = ""; // the same file can be picked again
              if (!picked) return;
              file.current = picked;
              const result = await send<Found>(false);
              if (result) setFound(result);
            }}
          />
        </label>
      </div>
    </>
  );
}

function Line({ title, help, n, always = false }: { title: string; help: string; n: number; always?: boolean }) {
  if (!n && !always) return null;
  return (
    <Row title={title} help={help}>
      <span className="text-sm tabular-nums">{count(n)}</span>
    </Row>
  );
}
