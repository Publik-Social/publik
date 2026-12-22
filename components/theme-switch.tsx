"use client";

import { useSyncExternalStore } from "react";
import { SwitchTrack } from "@/components/switch-row";
import { rowHelp, rowTitle } from "@/components/setting-parts";

/** The `.dark` class is the truth: the head script sets it, the sun and moon in Contents change it too. */
const subscribe = (changed: () => void) => {
  const watcher = new MutationObserver(changed);
  watcher.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  return () => watcher.disconnect();
};
const isDark = () => document.documentElement.classList.contains("dark");

/** Dark mode as a settings row. */
export function ThemeSwitch() {
  const dark = useSyncExternalStore(subscribe, isDark, () => false);
  return (
    <label className="flex min-h-[60px] cursor-pointer items-start justify-between gap-6 py-3.5">
      <span>
        <span className={rowTitle}>Dark mode</span>
        <span className={rowHelp}>Only on this device.</span>
      </span>
      <input
        type="checkbox"
        role="switch"
        checked={dark}
        onChange={(e) => {
          document.documentElement.classList.toggle("dark", e.target.checked);
          try {
            localStorage.setItem("publik-theme", e.target.checked ? "dark" : "light");
          } catch {}
        }}
        className="peer sr-only"
      />
      <SwitchTrack />
    </label>
  );
}
