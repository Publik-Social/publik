"use client";

import { useRef, useState, useTransition } from "react";
import { X } from "lucide-react";
import { remotePeopleAction } from "@/app/actions";
import { PersonRow } from "@/components/person-row";
import { ProfileFollowButton } from "@/components/profile-follow-button";
import type { RemotePeople } from "@/lib/remote-people";

/**
 * Someone's readers or following count as a button: opens a sheet (the
 * People sheet's look) and loads the list from their server on first open.
 */
export function RemotePeopleSheet({
  actorUri,
  which,
  count,
  name,
}: {
  actorUri: string;
  which: "readers" | "following";
  count: number | null;
  /** their first name or name, for the sheet's heading */
  name: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [result, setResult] = useState<RemotePeople | null>(null);
  const [loading, startLoading] = useTransition();
  const close = () => ref.current?.close();
  const open = () => {
    ref.current?.showModal();
    if (!result) startLoading(async () => setResult(await remotePeopleAction(actorUri, which)));
  };
  const title = which === "readers" ? `Following ${name}` : `${name} follows`;
  const n = count ?? 0;

  return (
    <>
      <button type="button" onClick={open} aria-haspopup="dialog" className="underline decoration-dotted decoration-1 underline-offset-4 hover:text-foreground hover:decoration-solid">
        {count != null && <b className="mr-1 font-semibold text-foreground tabular-nums">{count}</b>}
        {which === "readers" ? (n === 1 ? "reader" : "readers") : "following"}
      </button>
      <dialog
        ref={ref}
        aria-label={title}
        onClick={(e) => {
          if (e.target === ref.current) close();
        }}
        className="m-auto w-[min(94vw,520px)] rounded-(--r-panel) bg-background p-0 text-left font-sans text-[15px] font-normal tracking-normal text-foreground normal-case shadow-2xl ring-1 ring-border backdrop:bg-black/50 backdrop:backdrop-blur-sm max-sm:mb-0 max-sm:w-full max-sm:max-w-full max-sm:rounded-b-none"
      >
        <div className="flex max-h-[85vh] flex-col">
          <div className="flex items-center justify-between px-6 pt-5 pb-3">
            <h2 className="truncate font-display text-[30px] leading-none tracking-[-0.022em]">{title}</h2>
            <button
              type="button"
              onClick={close}
              aria-label="Close"
              className="flex size-9 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <X className="size-5" />
            </button>
          </div>
          <div className="pane-scroll overflow-y-auto px-6 pt-1 pb-6">
            {loading || !result ? (
              <p className="py-4 text-[14.5px] text-muted-foreground">Asking their server&hellip;</p>
            ) : !result.ok ? (
              <p className="py-4 text-[14.5px] text-muted-foreground">
                Their server keeps this list private, or didn&rsquo;t answer. Some people choose to hide who they follow and who follows them.
              </p>
            ) : result.people.length === 0 ? (
              <p className="py-4 text-[14.5px] text-muted-foreground">Nobody yet.</p>
            ) : (
              <>
                <ul className="divide-y">
                  {result.people.map((p) => (
                    <PersonRow
                      key={p.actor_uri}
                      uri={p.actor_uri}
                      handle={p.handle}
                      name={p.name}
                      avatar={p.avatar}
                      action={<ProfileFollowButton actorUri={p.actor_uri} initial={p.state} locked={false} small />}
                    />
                  ))}
                </ul>
                {result.total != null && result.total > result.people.length && (
                  <p className="pt-4 text-[13.5px] text-muted-foreground">
                    The newest {result.people.length} of {result.total}. Their server has the full list.
                  </p>
                )}
              </>
            )}
          </div>
        </div>
      </dialog>
    </>
  );
}
