"use client";

import { Trash2 } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { deleteArchivedAction, publishArchivedAction } from "@/app/actions";
import { rowHelp, rowTitle } from "@/components/setting-parts";
import { Ask } from "@/components/setting-controls";
import { Button } from "@/components/ui/button";
import type { Visibility } from "@/lib/privacy";

export type ArchivedLine = { id: string; words: string; when: string; picture: string | null; clip: string | null; pictures: number };

const count = (n: number) => `${n.toLocaleString("en-GB")} ${n === 1 ? "post" : "posts"}`;
type Asking = { about: string[]; what: "publish" | "delete" } | null;

/** Posts only she can see: publish or delete one, or pick several. */
export function ArchiveList({ list, audience }: { list: ArchivedLine[]; audience: Visibility }) {
  const [picking, setPicking] = useState(false);
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  const [asking, setAsking] = useState<Asking>(null);
  const [failed, setFailed] = useState(false);
  const [pending, begin] = useTransition();
  const chosen = list.filter((p) => picked.has(p.id)).map((p) => p.id);
  const all = chosen.length === list.length;

  function run(work: () => Promise<void>) {
    setFailed(false);
    begin(async () => {
      try {
        await work();
        setPicking(false);
        setPicked(new Set());
      } catch {
        setFailed(true);
      }
      setAsking(null);
    });
  }

  function pick(id: string, on: boolean) {
    const next = new Set(picked);
    if (on) next.add(id);
    else next.delete(id);
    setPicked(next);
    setAsking(null);
  }

  const question = (about: string[]) =>
    asking?.what === "publish" ? (
      <WhoCanSee n={about.length} audience={audience} pending={pending} onYes={(who) => run(() => publishArchivedAction(about, who))} onNo={() => setAsking(null)} />
    ) : (
      <Ask
        title={about.length === 1 ? "Delete this post?" : `Delete ${count(about.length)}?`}
        text={about.length === 1 ? "It's deleted for good, with its pictures." : "They're deleted for good, with their pictures."}
        yes={pending ? "Deleting…" : "Delete"}
        no="Keep"
        onYes={() => !pending && run(() => deleteArchivedAction(about))}
        onNo={() => setAsking(null)}
      />
    );

  return (
    <div>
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
                      setPicked(new Set(all ? [] : list.map((p) => p.id)));
                      setAsking(null);
                    }}
                    className="size-4 accent-[var(--action)]"
                  />
                  All shown
                </label>
                <span className="ml-auto flex flex-wrap items-center gap-2">
                  <Button type="button" size="sm" disabled={chosen.length === 0 || pending} onClick={() => setAsking({ about: chosen, what: "publish" })}>
                    {chosen.length > 0 ? `Publish ${count(chosen.length)}` : "Publish"}
                  </Button>
                  <Button type="button" size="sm" variant="destructive" disabled={chosen.length === 0 || pending} onClick={() => setAsking({ about: chosen, what: "delete" })}>
                    Delete
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    disabled={pending}
                    onClick={() => {
                      setPicking(false);
                      setPicked(new Set());
                      setAsking(null);
                    }}
                  >
                    Done
                  </Button>
                </span>
              </>
            ) : (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                className="ml-auto"
                onClick={() => {
                  setPicking(true);
                  setAsking(null);
                }}
              >
                Select
              </Button>
            )}
          </div>
          {picking && asking && question(asking.about)}
        </div>
      )}
      {failed && (
        <p role="alert" className="pt-3 text-sm text-destructive">
          That didn&rsquo;t work. Try again.
        </p>
      )}
      <ul className="divide-y">
        {list.map((p) => {
          const name = p.words || `Post from ${p.when}`;
          return (
            <li key={p.id} className="py-2.5">
              <div className="flex items-center gap-3">
                {picking ? (
                  <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3">
                    <input type="checkbox" checked={picked.has(p.id)} onChange={(e) => pick(p.id, e.target.checked)} aria-label={name} className="size-4 shrink-0 accent-[var(--action)]" />
                    <Line post={p} />
                  </label>
                ) : (
                  <>
                    <Link href={`/posts/${p.id}`} scroll={false} className="group flex min-w-0 flex-1 items-center gap-3">
                      <Line post={p} />
                    </Link>
                    <Button type="button" size="sm" variant="secondary" disabled={pending} onClick={() => setAsking({ about: [p.id], what: "publish" })}>
                      Publish<span className="sr-only"> {name}</span>
                    </Button>
                    <Button type="button" size="icon" variant="ghost" aria-label={`Delete ${name}`} title="Delete" disabled={pending} onClick={() => setAsking({ about: [p.id], what: "delete" })}>
                      <Trash2 strokeWidth={1.6} />
                    </Button>
                  </>
                )}
              </div>
              {!picking && asking?.about[0] === p.id && question([p.id])}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function Line({ post }: { post: ArchivedLine }) {
  return (
    <>
      <span className="size-16 shrink-0 overflow-hidden rounded-(--r-media) bg-muted">
        {post.picture ? (
          // eslint-disable-next-line @next/next/no-img-element -- her own upload, served by us
          <img src={post.picture} alt="" loading="lazy" decoding="async" className="size-full object-cover" />
        ) : post.clip ? (
          <video src={`${post.clip}#t=0.1`} muted playsInline preload="metadata" className="size-full object-cover" />
        ) : null}
      </span>
      <span className="min-w-0">
        <span className={`${rowTitle} truncate group-hover:underline`}>{post.words || (post.picture ? "Without words" : "Clip without words")}</span>
        <span className={rowHelp}>
          {post.when}
          {post.pictures > 1 && ` · ${post.pictures} pictures`}
        </span>
      </span>
    </>
  );
}

/** Asked each time: these were hidden, so nothing goes out in the open by itself. */
function WhoCanSee({ n, audience, pending, onYes, onNo }: { n: number; audience: Visibility; pending: boolean; onYes: (who: Visibility) => void; onNo: () => void }) {
  const [who, setWho] = useState<Visibility>(audience);
  return (
    <fieldset className="mt-3 rounded-(--r-media) border bg-card px-4 py-4">
      <legend className="contents">
        <span className="block text-sm font-medium">{n === 1 ? "Who can see this post?" : `Who can see these ${count(n)}?`}</span>
      </legend>
      <div className="mt-2 grid gap-1 text-sm">
        {([["public", "Everyone"], ["private", "Only your followers"]] as const).map(([value, text]) => (
          <label key={value} className="flex min-h-8 cursor-pointer items-center gap-2.5">
            <input type="radio" name="who" checked={who === value} onChange={() => setWho(value)} className="size-4 accent-[var(--action)]" />
            {text}
          </label>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button type="button" size="sm" disabled={pending} onClick={() => onYes(who)}>
          {pending ? "Publishing…" : "Publish"}
        </Button>
        <Button type="button" size="sm" variant="secondary" disabled={pending} onClick={onNo}>
          Cancel
        </Button>
      </div>
    </fieldset>
  );
}
