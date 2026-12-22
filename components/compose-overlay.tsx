"use client";

import { usePathname, useRouter } from "next/navigation";
import type { ReactNode } from "react";

/**
 * The frame of the composer when it opens over a page: full screen on
 * phones, a centred card over a dimmed page from sm up. A click on the
 * backdrop goes back (the text stays as a local draft).
 */
export function ComposeOverlay({ children }: { children: ReactNode }) {
  const router = useRouter();
  const here = usePathname();
  // Next keeps an overlay up on pages that have none of their own: after an
  // episode is published, the composer would stay over the episode
  if (here !== "/compose") return null;
  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-background sm:bg-black/45 sm:backdrop-blur-[2px] animate-in fade-in duration-150"
      role="dialog"
      aria-modal="true"
      aria-label="New post"
      onClick={(e) => {
        // an episode on its way up is only left with Cancel
        if (!e.currentTarget.querySelector("[data-uploading]")) router.back();
      }}
    >
      <section
        className="flex min-h-dvh flex-col bg-background sm:mx-auto sm:my-[8vh] sm:min-h-0 sm:w-[min(92vw,600px)] sm:overflow-hidden sm:rounded-(--r-panel) sm:bg-card sm:shadow-2xl sm:ring-1 sm:ring-border animate-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </section>
    </div>
  );
}
