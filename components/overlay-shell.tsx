"use client";

import { useEffect, type ReactNode } from "react";

/**
 * The frame every post overlay shares (her posts via the /posts/[id]
 * intercept, her reposts in place): dimmed backdrop, a centred card,
 * Escape and backdrop clicks close it.
 */
export function OverlayShell({ label, onClose, children }: { label: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-black/60 backdrop-blur-sm animate-in fade-in duration-150"
      role="dialog"
      aria-modal="true"
      aria-label={label}
      onClick={onClose}
    >
      <article
        className="mx-auto my-[6vh] flex w-[min(94vw,540px)] flex-col gap-3 rounded-3xl bg-card p-4 shadow-2xl ring-1 ring-border animate-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </article>
    </div>
  );
}
