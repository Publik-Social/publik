"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { directRequestAction } from "@/app/actions";
import { buttonVariants } from "@/components/ui/button";

type What = "accept" | "delete" | "block";

/**
 * Accept, Delete or Block under a message from a stranger. Delete and Block
 * ask once more: deleted messages don't come back, and a block is sent to
 * the other server.
 */
export function RequestActions({ actorUri, name, handle, firstName }: { actorUri: string; name: string | null; handle: string | null; firstName: string }) {
  const router = useRouter();
  const [asking, setAsking] = useState<"delete" | "block" | null>(null);
  const [failed, setFailed] = useState(false);
  const [pending, startTransition] = useTransition();

  const act = (what: What) => {
    setFailed(false);
    startTransition(async () => {
      const r = await directRequestAction(actorUri, what, { name, handle }).catch(() => ({ ok: false }));
      if (!r.ok) return setFailed(true);
      router.replace(what === "accept" ? `/inbox?with=${encodeURIComponent(actorUri)}` : "/inbox?requests=1");
    });
  };

  return (
    <div className="flex flex-wrap items-center gap-2 px-1 pt-3">
      <p className="mr-auto text-[13.5px] text-muted-foreground">
        {failed
          ? "That didn’t work. Try again."
          : asking === "delete"
            ? "Delete these messages? They won’t come back."
            : asking === "block"
              ? `Block ${firstName}? They can’t write to you or follow you.`
              : `Accept to move this to Messages. Answering ${firstName} accepts too.`}
      </p>
      {asking ? (
        <>
          <button type="button" disabled={pending} onClick={() => setAsking(null)} className={buttonVariants({ size: "sm", variant: "secondary" })}>
            Cancel
          </button>
          <button type="button" disabled={pending} onClick={() => act(asking)} className={buttonVariants({ size: "sm", variant: "destructive" })}>
            {asking === "delete" ? "Delete" : "Block"}
          </button>
        </>
      ) : (
        <>
          <button type="button" disabled={pending} onClick={() => setAsking("block")} className={buttonVariants({ size: "sm", variant: "ghost" })}>
            Block
          </button>
          <button type="button" disabled={pending} onClick={() => setAsking("delete")} className={buttonVariants({ size: "sm", variant: "ghost" })}>
            Delete
          </button>
          <button type="button" disabled={pending} onClick={() => act("accept")} className={buttonVariants({ size: "sm" })}>
            Accept
          </button>
        </>
      )}
    </div>
  );
}
