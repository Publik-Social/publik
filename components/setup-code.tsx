"use client";

import { useEffect, useSyncExternalStore, type ReactNode } from "react";
import { fieldClass } from "@/components/ui/input";

/**
 * The setup code, brought by the button in the host's email: /setup#code=…
 * What's after the # is never sent to a server. It's taken out of the address
 * right away and kept in this tab, so it's still there after a reload or a
 * password that was too short.
 */
const KEY = "publik-setup-code";
let kept = ""; // for browsers that don't let us store anything

function take() {
  const found = /^#code=([^&]+)/.exec(window.location.hash);
  if (!found) return;
  try {
    kept = decodeURIComponent(found[1]);
    sessionStorage.setItem(KEY, kept);
  } catch {}
  window.history.replaceState(null, "", window.location.pathname + window.location.search);
}

const read = () => {
  try {
    return sessionStorage.getItem(KEY) ?? kept;
  } catch {
    return kept;
  }
};

function subscribe(changed: () => void) {
  const look = () => {
    take();
    changed();
  };
  look();
  // the button in the email, pressed again while this page is open
  window.addEventListener("hashchange", look);
  return () => window.removeEventListener("hashchange", look);
}

/** Not the right one after all: don't send it again. */
function forget() {
  kept = "";
  try {
    sessionStorage.removeItem(KEY);
  } catch {}
}

/** The code the link brought, or "" when it didn't bring one. */
export const useSetupCode = () => useSyncExternalStore(subscribe, read, () => "");

/** Runs before the first paint, so the box doesn't show for a moment to someone whose link has the code. */
export const HIDE_BOX = `try{if(/^#code=./.test(location.hash)||(sessionStorage.getItem("${KEY}")&&!/[?&]error=code/.test(location.search)))document.getElementById("setup-code-box").hidden=true}catch(e){}`;

/** Asks for the code only when the link didn't bring it, or brought the wrong one. */
export function SetupCode({ wrong, children }: { wrong: boolean; children: ReactNode }) {
  const code = useSetupCode();
  useEffect(() => {
    if (wrong) forget();
  }, [wrong]);
  if (code && !wrong) return <input type="hidden" name="code" value={code} />;
  return (
    <div id="setup-code-box" suppressHydrationWarning className="flex flex-col gap-1.5 [[hidden]]:hidden">
      <label htmlFor="setup-code" className="text-sm font-medium">Setup code</label>
      <input
        id="setup-code"
        name="code"
        required
        autoComplete="off"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        aria-describedby="setup-code-help"
        className={`${fieldClass} h-11 px-3.5`}
      />
      <div id="setup-code-help" className="text-xs text-muted-foreground">{children}</div>
    </div>
  );
}
