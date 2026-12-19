"use client";

import { useEffect, useState } from "react";

/** Sun/moon for the dark tokens (direction 2026-12-19): choice stored, applied pre-paint by the inline head script. */
export function ThemeToggle() {
  const [dark, setDark] = useState(false);

  useEffect(() => {
    setDark(document.documentElement.classList.contains("dark"));
  }, []);

  return (
    <button
      type="button"
      aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
      className="flex h-8 items-center justify-center border px-2 text-sm leading-none hover:bg-accent"
      onClick={() => {
        const next = !dark;
        document.documentElement.classList.toggle("dark", next);
        try {
          localStorage.setItem("publik-theme", next ? "dark" : "light");
        } catch {}
        setDark(next);
      }}
    >
      {dark ? "☀" : "☾"}
    </button>
  );
}
