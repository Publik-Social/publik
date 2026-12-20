"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ReplyBox } from "@/components/reply-box";
import { ReplyMark } from "@/components/icons";

/** "Reply" under a conversation in Messages; opens a private answer to their newest message. */
export function DirectReply({ itemId, objectUri, handle }: { itemId: string; objectUri: string; handle: string | null }) {
  const [open, setOpen] = useState(false);
  const router = useRouter();

  if (!open) {
    return (
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="flex h-8 items-center gap-1.5 rounded-lg px-2 text-[13.5px] font-medium text-ink-2 transition-colors hover:bg-tile hover:text-highlight"
        >
          <ReplyMark className="size-[17px]" strokeWidth={1.5} />
          Reply
        </button>
      </div>
    );
  }
  return (
    <ReplyBox
      objectUri={objectUri}
      directItemId={itemId}
      handle={handle}
      // a failed delivery shows "Not delivered. Retry" on the message itself
      onDone={() => {
        setOpen(false);
        router.refresh();
      }}
    />
  );
}
