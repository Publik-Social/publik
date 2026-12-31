"use client";

import { useEffect, useRef, useState } from "react";
import { fieldShellClass } from "@/components/ui/input";

/**
 * A password asked for once and shown as it's typed, so a typo is easy to see.
 * It turns into a password field as the form is sent, which is when browsers
 * offer to save it.
 */
export function NewPassword({ min }: { min: number }) {
  const [shown, setShown] = useState(true);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const form = input.current?.form;
    const hide = () => setShown(false);
    form?.addEventListener("submit", hide);
    return () => form?.removeEventListener("submit", hide);
  }, []);
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor="password" className="text-sm font-medium">Choose a password</label>
      <div className={`flex items-center overflow-hidden ${fieldShellClass}`}>
        <input
          ref={input}
          id="password"
          name="password"
          type={shown ? "text" : "password"}
          required
          minLength={min}
          autoComplete="new-password"
          autoCapitalize="none"
          autoCorrect="off"
          // some browsers send what's typed away to check its spelling
          spellCheck={false}
          aria-describedby="password-help"
          className="h-11 min-w-0 flex-1 bg-transparent px-3.5 text-[16px] outline-none"
        />
        <button
          type="button"
          aria-controls="password"
          aria-label={shown ? "Hide password" : "Show password"}
          onClick={() => setShown(!shown)}
          className="h-11 cursor-pointer px-3.5 text-[13.5px] text-muted-foreground underline underline-offset-4 hover:text-foreground"
        >
          {shown ? "Hide" : "Show"}
        </button>
      </div>
      <p id="password-help" className="text-xs text-muted-foreground">At least {min} characters.</p>
    </div>
  );
}
