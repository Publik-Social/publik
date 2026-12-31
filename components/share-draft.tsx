"use client";

import { useState, useTransition } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { shareDraftAction, stopSharingAction } from "@/app/draft/actions";
import { CopyLink } from "@/components/copy-link";
import { Sheet } from "@/components/sheet";
import { Button, buttonVariants } from "@/components/ui/button";

/** In the editor: a link to the draft as it is, for somebody to read and comment on. */
export function ShareDraft({ shared, onSave, className }: { className: string; shared: boolean; onSave: () => Promise<string | null> }) {
  const [open, setOpen] = useState(false);
  const [link, setLink] = useState<string | null>(null);
  const [on, setOn] = useState(shared);
  const [post, setPost] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, start] = useTransition();

  const share = () => {
    setOpen(true);
    start(async () => {
      setFailed(false);
      const id = await onSave().catch(() => null);
      const made = id ? await shareDraftAction(id).catch(() => null) : null;
      setPost(id);
      setLink(made);
      setOn(made != null);
      setFailed(!made);
    });
  };
  const stop = () =>
    start(async () => {
      if (post) await stopSharingAction(post).catch(() => {});
      setLink(null);
      setOn(false);
      setOpen(false);
    });

  return (
    <>
      <Button type="button" variant="ghost" className={className} onClick={share}>
        {on ? "Shared" : "Share draft"}
      </Button>
      {/* outside the header, which would hold it in */}
      {open && createPortal(
        <Sheet label="Share the draft" onClose={() => setOpen(false)}>
          <h2 className="font-serif text-[28px] leading-[1.1] tracking-[-0.02em]">Share the draft</h2>
          <p className="mt-2 font-serif text-[18px] leading-[1.45] text-ink-2">Whoever has the link reads it as you change it, and can comment in the text. The comments are for you and them, and aren&rsquo;t published.</p>
          {link && <p className="mt-4 truncate rounded-lg bg-muted px-3.5 py-3 text-[14px]">{link}</p>}
          {failed && (
            <p role="alert" className="mt-4 text-[13.5px] text-destructive">
              The draft couldn&rsquo;t be shared. Give it a title and try again.
            </p>
          )}
          <div className="mt-5 flex flex-wrap gap-2">
            {link ? (
              <>
                <CopyLink link={link} label="Copy link" />
                <Link href={new URL(link).pathname} className={buttonVariants({ size: "sm", variant: "secondary" })}>
                  Read the comments
                </Link>
                <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={stop}>
                  Stop sharing
                </Button>
              </>
            ) : (
              busy && <span className="text-[14px] text-muted-foreground">One moment…</span>
            )}
          </div>
        </Sheet>,
        document.body,
      )}
    </>
  );
}
