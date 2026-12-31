"use client";

import { useEffect, useState, useTransition } from "react";
import { checkLinkAction } from "@/app/actions";
import { CopyLink } from "@/components/copy-link";
import { VerifiedMark } from "@/components/verified-badge";
import { Button } from "@/components/ui/button";
import type { LinkState } from "@/lib/verified-links";

/** Under a saved link: whether the site links back, and what to put there when it doesn't. */
export function LinkStatus({ value, label, address, known }: { value: string; label: string; address: string; known: LinkState | null }) {
  const [state, setState] = useState(known);
  const [failed, setFailed] = useState(false);
  const [checking, start] = useTransition();
  const check = () =>
    start(async () => {
      try {
        setState(await checkLinkAction(value));
        setFailed(false);
      } catch {
        setFailed(true);
      }
    });
  useEffect(() => {
    if (known === null) check();
    // once, when the form opens or a new link is saved
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const code = `<a rel="me" href="${address}">Publik</a>`;
  const missing = !checking && !failed && (state === "missing" || state === "stopped");
  const again = !checking && (failed || (state !== null && state !== "linked"));
  return (
    <div className="flex flex-col items-start gap-2 text-[13.5px] leading-snug text-muted-foreground">
      <p role="status" className="flex items-start gap-1.5 break-words">
        {checking || (state === null && !failed) ? (
          `Checking whether ${label} links back…`
        ) : failed || state === "silent" ? (
          `${label} couldn’t be opened just now. Try again in a while.`
        ) : state === "linked" ? (
          <>
            <VerifiedMark className="mt-px size-4 shrink-0" />
            <span>Verified. {label} links back to you, so people see this badge beside it.</span>
          </>
        ) : state === "stopped" ? (
          `${label} doesn’t link back any more, so its badge is gone. Put this link back on that page to get it again.`
        ) : (
          `Is this your site? Put this link on that page and it gets a verification badge.`
        )}
      </p>
      {missing && <code className="max-w-full rounded-lg bg-muted px-2.5 py-1.5 font-mono text-[12px] break-all text-foreground select-all">{code}</code>}
      {(missing || again) && (
        <div className="flex flex-wrap gap-2">
          {missing && <CopyLink link={code} label="Copy" variant="secondary" />}
          <Button type="button" variant="ghost" size="sm" onClick={check}>
            Check again
          </Button>
        </div>
      )}
    </div>
  );
}
