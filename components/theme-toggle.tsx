"use client";

import { MoonIcon, SunIcon } from "@/components/icons";

/**
 * Sun/moon for the dark tokens (direction 2026-12-19): choice stored, applied
 * pre-paint by the inline head script. The icon follows the `.dark` class via
 * CSS, so there is no state to sync and no flash of the wrong icon.
 */
export function ThemeToggle({ className = "" }: { className?: string }) {
  return (
    <button
      type="button"
      aria-label="Toggle dark mode"
      title="Toggle dark mode"
      className={`flex size-[38px] items-center justify-center rounded-lg text-ink-2 transition-colors hover:bg-muted hover:text-foreground active:scale-95 ${className}`}
      onClick={() => {
        const next = !document.documentElement.classList.contains("dark");
        document.documentElement.classList.toggle("dark", next);
        try {
          localStorage.setItem("publik-theme", next ? "dark" : "light");
        } catch {}
      }}
    >
      <MoonIcon className="size-[19px] dark:hidden" />
      <SunIcon className="hidden size-[19px] dark:block" />
    </button>
  );
}
