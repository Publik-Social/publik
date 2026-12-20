"use client";

import { useState } from "react";

/** Setup screen: the handle, with the whole address it makes shown as you type. */
export function HandleField({ domain, defaultValue, max, className }: { domain: string; defaultValue: string; max: number; className: string }) {
  const [handle, setHandle] = useState(defaultValue);
  const shown = handle.trim().replace(/^@/, "").toLowerCase() || "yourname";
  return (
    <label className="flex flex-col gap-1.5 text-sm font-medium">
      Your handle
      <input
        name="handle"
        required
        maxLength={max}
        pattern="@?[A-Za-z0-9_]+"
        value={handle}
        onChange={(e) => setHandle(e.target.value)}
        placeholder="yourname"
        autoComplete="username"
        autoCapitalize="none"
        spellCheck={false}
        className={className}
      />
      <span className="text-xs font-normal text-muted-foreground">
        Your address will be{" "}
        <span className="font-medium text-foreground">
          @{shown}@{domain}
        </span>
        . People use it to follow you, so pick one you want to keep.
      </span>
    </label>
  );
}
