"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ReplyBox } from "@/components/reply-box";
import { ReplyMark } from "@/components/icons";

/**
 * "Reply" under a reply or mention in Activity: answers it in place. The
 * answer is a public reply, like one written in the stream (it becomes her
 * note and goes to the author).
 */
export function ActivityReply({ objectUri, handle, group = null, children }: { objectUri: string; handle: string | null; group?: { actorUri: string; name: string | null; handle: string; private: boolean } | null; children?: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();

  return (
    <>
      <div className="mt-2 flex flex-wrap items-center gap-x-1 gap-y-1">
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          className="-ml-2 flex h-8 items-center gap-1.5 rounded-lg px-2 text-[13.5px] font-medium text-ink-2 transition-colors hover:bg-tile hover:text-highlight"
        >
          <ReplyMark className="size-[17px]" strokeWidth={1.5} />
          Reply
        </button>
        {children}
      </div>
      {open && (
        <ReplyBox
          objectUri={objectUri}
          handle={handle}
          group={group}
          onDone={() => {
            setOpen(false);
            router.refresh();
          }}
        />
      )}
    </>
  );
}
