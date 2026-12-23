"use client";

import { Trash2 } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { deleteDraftsAction } from "@/app/actions";
import { Empty, rowHelp, rowTitle, Section } from "@/components/setting-parts";
import { Ask } from "@/components/setting-controls";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export type DraftLine = { id: string; title: string; when: string };

/** From this many drafts there is a field to find one by its title. */
const FIND_FROM = 10;
const drafts = (n: number) => `${n} ${n === 1 ? "draft" : "drafts"}`;

/** Her drafts: open one, delete one, or pick several and delete them together. */
export function DraftList({ list }: { list: DraftLine[] }) {
  const [find, setFind] = useState("");
  const [picking, setPicking] = useState(false);
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  /** what the question on screen is about: one draft's id, or "picked" */
  const [asking, setAsking] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [pending, begin] = useTransition();

  const words = find.trim().toLowerCase();
  const shown = words ? list.filter((d) => d.title.toLowerCase().includes(words)) : list;
  // only what she can see: a draft picked before searching isn't deleted out of sight
  const chosen = shown.filter((d) => picked.has(d.id));
  const all = shown.length > 0 && chosen.length === shown.length;

  function remove(ids: string[]) {
    setFailed(false);
    begin(async () => {
      try {
        await deleteDraftsAction(ids);
        setPicking(false);
        setPicked(new Set());
      } catch {
        setFailed(true);
      }
      setAsking(null);
    });
  }

  function stopPicking() {
    setPicking(false);
    setPicked(new Set());
    setAsking(null);
  }

  function pick(id: string, on: boolean) {
    const next = new Set(picked);
    if (on) next.add(id);
    else next.delete(id);
    setPicked(next);
    setAsking(null);
  }

  if (list.length === 0) {
    return (
      <Section title="Drafts">
        <Empty>
          No drafts.{" "}
          <Link href="/write" className="font-medium text-highlight hover:underline">
            Write an essay
          </Link>
        </Empty>
      </Section>
    );
  }

  return (
    <Section title="Drafts">
      {list.length > 1 && (
        <div className="border-b py-3">
          <div className="flex min-h-[38px] flex-wrap items-center gap-2">
            {picking ? (
              <>
                <label className="flex min-h-[38px] cursor-pointer items-center gap-3 pr-3 text-sm">
                  <input
                    type="checkbox"
                    checked={all}
                    onChange={() => {
                      setPicked(new Set(all ? [] : shown.map((d) => d.id)));
                      setAsking(null);
                    }}
                    className="size-4 accent-[var(--action)]"
                  />
                  {words ? "All found" : "All"}
                </label>
                <span className="ml-auto flex items-center gap-2">
                  <Button type="button" size="sm" variant="destructive" disabled={chosen.length === 0 || pending} onClick={() => setAsking("picked")}>
                    {chosen.length > 0 ? `Delete ${drafts(chosen.length)}` : "Delete"}
                  </Button>
                  <Button type="button" size="sm" variant="ghost" disabled={pending} onClick={stopPicking}>
                    Done
                  </Button>
                </span>
              </>
            ) : (
              <>
                <span className="text-sm text-muted-foreground">{drafts(list.length)}</span>
                <Button type="button" size="sm" variant="secondary" className="ml-auto" onClick={() => setPicking(true)}>
                  Select
                </Button>
              </>
            )}
          </div>
          {list.length >= FIND_FROM && (
            <Input
              type="search"
              value={find}
              onChange={(e) => {
                setFind(e.target.value);
                setAsking(null);
              }}
              placeholder="Find a draft"
              aria-label="Find a draft by its title"
              className="mt-2.5"
            />
          )}
          {asking === "picked" && (
            <Ask
              title={`Delete ${drafts(chosen.length)}?`}
              text="They're deleted for good, with their pictures."
              yes={pending ? "Deleting…" : "Delete"}
              no="Keep"
              onYes={() => !pending && remove(chosen.map((d) => d.id))}
              onNo={() => setAsking(null)}
            />
          )}
        </div>
      )}
      {failed && (
        <p role="alert" className="pt-3 text-sm text-destructive">
          That didn&rsquo;t work. Try again.
        </p>
      )}
      {shown.length === 0 && <Empty>No draft has that in its title.</Empty>}
      <ul className="divide-y">
        {shown.map((d) => (
          <li key={d.id} className="py-1.5">
            <div className="flex items-center gap-1">
              {picking ? (
                <label className="flex min-h-[52px] min-w-0 flex-1 cursor-pointer items-center gap-3">
                  <input type="checkbox" checked={picked.has(d.id)} onChange={(e) => pick(d.id, e.target.checked)} className="size-4 shrink-0 accent-[var(--action)]" />
                  <Words draft={d} />
                </label>
              ) : (
                <>
                  <Link href={`/write/${d.id}`} className="group flex min-h-[52px] min-w-0 flex-1 items-center">
                    <Words draft={d} />
                  </Link>
                  <Button type="button" size="icon" variant="ghost" aria-label={`Delete ${d.title}`} title="Delete" disabled={pending} onClick={() => setAsking(d.id)}>
                    <Trash2 strokeWidth={1.6} />
                  </Button>
                </>
              )}
            </div>
            {asking === d.id && (
              <div className="pb-3">
                <Ask
                  title="Delete this draft?"
                  text="It's deleted for good, with its pictures."
                  yes={pending ? "Deleting…" : "Delete"}
                  no="Keep"
                  onYes={() => !pending && remove([d.id])}
                  onNo={() => setAsking(null)}
                />
              </div>
            )}
          </li>
        ))}
      </ul>
    </Section>
  );
}

function Words({ draft }: { draft: DraftLine }) {
  return (
    <span className="min-w-0">
      <span className={`${rowTitle} truncate group-hover:underline`}>{draft.title}</span>
      <span className={rowHelp}>{draft.when}</span>
    </span>
  );
}
