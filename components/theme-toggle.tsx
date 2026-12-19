"use client";

import { Moon, Sun } from "lucide-react";

/**
 * Sun/moon for the dark tokens (direction 2026-12-19): choice stored, applied
 * pre-paint by the inline head script. The icon follows the `.dark` class via
 * CSS, so there is no state to sync and no flash of the wrong icon.
 */
export function ThemeToggle() {
  return (
    <button
      type="button"
      aria-label="Toggle dark mode"
      title="Toggle dark mode"
      className="flex size-9 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground active:scale-95"
      onClick={() => {
        const next = !document.documentElement.classList.contains("dark");
        document.documentElement.classList.toggle("dark", next);
        try {
          localStorage.setItem("publik-theme", next ? "dark" : "light");
        } catch {}
      }}
    >
      <Moon className="size-[18px] dark:hidden" strokeWidth={1.9} />
      <Sun className="hidden size-[18px] dark:block" strokeWidth={1.9} />
    </button>
  );
}
