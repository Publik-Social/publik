"use client";

import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

/** The seal: eight true circles joined by true arcs, and a tick. */
export function VerifiedMark({ className = "size-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" className={className}>
      <path fill="var(--verified)" d="M12.73 2.11A3.7 3.7 0 0 1 18.47 4.48A1.3 1.3 0 0 0 19.51 5.53A3.7 3.7 0 0 1 21.88 11.26A1.3 1.3 0 0 0 21.88 12.73A3.7 3.7 0 0 1 19.51 18.47A1.3 1.3 0 0 0 18.47 19.51A3.7 3.7 0 0 1 12.73 21.88A1.3 1.3 0 0 0 11.26 21.88A3.7 3.7 0 0 1 5.53 19.51A1.3 1.3 0 0 0 4.48 18.47A3.7 3.7 0 0 1 2.11 12.73A1.3 1.3 0 0 0 2.11 11.26A3.7 3.7 0 0 1 4.48 5.53A1.3 1.3 0 0 0 5.53 4.48A3.7 3.7 0 0 1 11.26 2.11A1.3 1.3 0 0 0 12.73 2.11Z" />
      <path fill="none" stroke="var(--verified-tick)" strokeWidth={2.3} strokeLinecap="round" strokeLinejoin="round" d="M7.7 12.35L10.7 15.3L16.35 8.95" />
    </svg>
  );
}

/** Beside a site that links back. A tap says what was checked, and what wasn't. */
export function VerifiedLink({ address }: { address: string }) {
  return (
    <Popover>
      {/* the margins cancel the padding: easy to hit, and the row stays as tall as the others */}
      <PopoverTrigger aria-label={`Verified website: ${address} links back to this profile`} className="-my-1.5 -mr-1.5 ml-[-1px] inline-flex rounded-full p-1.5 align-[-4px] outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <VerifiedMark />
      </PopoverTrigger>
      <PopoverContent className="w-72 p-4">
        <p className="flex items-center gap-1.5 text-[14.5px] font-semibold">
          <VerifiedMark /> Verified website
        </p>
        <p className="mt-1.5 text-[13.5px] leading-snug text-pretty break-words text-ink-2">
          {address} links back to this profile, so the same person or team most likely runs both. Publik checks the link, not who they are.
        </p>
      </PopoverContent>
    </Popover>
  );
}
