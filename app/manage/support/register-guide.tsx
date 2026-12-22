"use client";

import { useState } from "react";
import { buttonVariants } from "@/components/ui/button";
import { fieldClass } from "@/components/ui/input";
import { REGISTER } from "@/lib/support/register";

/** "I don't have a business yet": the official page for each country Mollie takes. */
export function RegisterGuide() {
  const [name, setName] = useState("");
  const place = REGISTER.find((r) => r.name === name);
  return (
    <details className="rounded-2xl border px-4 py-3">
      <summary className="cursor-pointer text-sm font-medium">I don&rsquo;t have a business yet</summary>
      <div className="mt-3 flex flex-col gap-3 text-sm text-ink-2">
        <p>
          Mollie only takes registered businesses. The simplest kind, run by one person in their own name, is enough. In Sweden
          that&rsquo;s an enskild firma.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <select aria-label="Your country" value={name} onChange={(e) => setName(e.target.value)} className={`${fieldClass} h-[38px] w-auto max-w-full px-3`}>
            <option value="">Your country…</option>
            {REGISTER.map((r) => (
              <option key={r.name}>{r.name}</option>
            ))}
            <option value="other">Another country</option>
          </select>
          {place && (
            <a href={place.url} target="_blank" rel="noreferrer" className={buttonVariants({ variant: "secondary" })}>
              How to register, on {place.site}
            </a>
          )}
        </div>
        {name === "other" && <p>Mollie doesn&rsquo;t work there yet, so you can&rsquo;t take support through Publik for now.</p>}
        <p className="text-xs text-muted-foreground">
          A business means bookkeeping and tax returns, and it can affect unemployment and other benefits. Check what it means for
          you with your tax office first.
        </p>
      </div>
    </details>
  );
}
