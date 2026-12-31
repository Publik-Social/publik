"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Check } from "lucide-react";
import { keepReplyAction } from "@/app/actions";
import { ReplyBox } from "@/components/reply-box";
import { Button } from "@/components/ui/button";

/** Under a listener's reply: answer it now, or keep it for a later episode. */
export function ReplyTools({ uri, handle, kept }: { uri: string; handle: string | null; kept: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [sent, setSent] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button type="button" size="sm" variant="secondary" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
          Answer
        </Button>
        <Button
          type="button"
          size="sm"
          variant="secondary"
          disabled={pending}
          aria-pressed={kept}
          onClick={() => start(() => keepReplyAction(uri, !kept))}
          className={kept ? "border-transparent bg-tile text-highlight hover:bg-tile hover:brightness-95" : ""}
        >
          {kept && <Check />}
          {kept ? "Kept" : "Keep for later"}
        </Button>
        {sent && <span role="status" className="text-[13px] text-muted-foreground">{sent}</span>}
      </div>
      {open && (
        <ReplyBox
          objectUri={uri}
          handle={handle}
          onDone={({ delivered }) => {
            setOpen(false);
            setSent(delivered ? null : "Saved on your page, but their server didn’t answer.");
            router.refresh();
          }}
        />
      )}
    </>
  );
}
