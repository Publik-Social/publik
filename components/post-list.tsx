"use client";

import { Trash2 } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { deleteArchivedAction, publishArchivedAction, setAudienceAction } from "@/app/actions";
import { AudienceChoice, type Seen } from "@/components/audience-choice";
import { rowHelp, rowTitle } from "@/components/setting-parts";
import { Ask } from "@/components/setting-controls";
import { Button } from "@/components/ui/button";
import type { Audience } from "@/lib/audience";

export type PostLine = Seen & { id: string; href: string; words: string; when: string; picture: string | null; clip: string | null; pictures: number };

const count = (n: number) => `${n.toLocaleString("en-GB")} ${n === 1 ? "post" : "posts"}`;
type Asking = { about: string[]; what: "who" | "delete" } | null;

/**
 * Manage > Posts and Manage > Archive: change who can see one post, or pick
 * several. In the archive that means publishing them, and they can go for good.
 */
export function PostList({ list, archive, start }: { list: PostLine[]; archive: boolean; /** the answer ticked first */ start: Audience }) {
  const router = useRouter();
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

  async function change(ids: string[], who: Audience) {
    const { ok } = await setAudienceAction(ids, who);
    router.refresh();
    if (!ok) throw new Error("not all changed");
  }

  function pick(id: string, on: boolean) {
    const next = new Set(picked);
    if (on) next.add(id);
    else next.delete(id);
    setPicked(next);
    setAsking(null);
  }

  const question = (about: string[]) =>
    asking?.what === "who" ? (
      <div className="mt-3 rounded-(--r-media) border bg-card px-4 py-4">
        <AudienceChoice
          key={about.join()}
          title={about.length === 1 ? "Who can see this post?" : `Who can see these ${count(about.length)}?`}
          posts={list.filter((p) => about.includes(p.id))}
          options={archive ? ["public", "private"] : ["public", "private", "me"]}
          start={about.length === 1 && !archive ? list.find((p) => p.id === about[0])!.who : start}
          yes={archive ? "Publish" : "Change"}
          busy={archive ? "Publishing…" : "Changing…"}
          pending={pending}
          onYes={(who) => run(() => (archive && who !== "me" ? publishArchivedAction(about, who) : change(about, who)))}
          onNo={() => setAsking(null)}
        />
      </div>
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
                  <Button type="button" size="sm" disabled={chosen.length === 0 || pending} onClick={() => setAsking({ about: chosen, what: "who" })}>
                    {`${archive ? "Publish" : "Change"}${chosen.length > 0 ? ` ${count(chosen.length)}` : ""}`}
                  </Button>
                  {archive && (
                    <Button type="button" size="sm" variant="destructive" disabled={chosen.length === 0 || pending} onClick={() => setAsking({ about: chosen, what: "delete" })}>
                      Delete
                    </Button>
                  )}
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
                    <Link href={p.href} scroll={false} className="group flex min-w-0 flex-1 items-center gap-3">
                      <Line post={p} />
                    </Link>
                    <Button type="button" size="sm" variant="secondary" disabled={pending} onClick={() => setAsking({ about: [p.id], what: "who" })}>
                      {archive ? "Publish" : "Change"}
                      <span className="sr-only"> {name}</span>
                    </Button>
                    {archive && (
                      <Button type="button" size="icon" variant="ghost" aria-label={`Delete ${name}`} title="Delete" disabled={pending} onClick={() => setAsking({ about: [p.id], what: "delete" })}>
                        <Trash2 strokeWidth={1.6} />
                      </Button>
                    )}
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

function Line({ post }: { post: PostLine }) {
  return (
    <>
      {(post.picture || post.clip) && (
        <span className="size-16 shrink-0 overflow-hidden rounded-(--r-media) bg-muted">
          {post.picture ? (
            // eslint-disable-next-line @next/next/no-img-element -- her own upload, served by us
            <img src={post.picture} alt="" loading="lazy" decoding="async" className="size-full object-cover" />
          ) : (
            <video src={`${post.clip}#t=0.1`} muted playsInline preload="metadata" className="size-full object-cover" />
          )}
        </span>
      )}
      <span className="min-w-0">
        <span className={`${rowTitle} truncate group-hover:underline`}>{post.words || (post.clip ? "Clip without words" : "Without words")}</span>
        <span className={rowHelp}>
          {post.when}
          {post.who !== "me" && ` · ${post.who === "public" ? "Everyone" : "Followers only"}`}
          {post.pictures > 1 && ` · ${post.pictures} pictures`}
        </span>
      </span>
    </>
  );
}
