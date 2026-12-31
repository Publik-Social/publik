"use client";

import { useState, useTransition } from "react";
import { startSupportAction } from "@/app/support/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type Option = { monthly: number; month: number; year: number };
type Period = "month" | "year";

const ERRORS = {
  empty: "Type your email address first. Your receipts go there.",
  address: "That doesn’t look like an email address.",
  amount: "These amounts just changed. Reload the page and pick again.",
  wait: "Too many tries just now. Wait an hour, then try again.",
  off: "Support was just turned off here.",
  failed: "We couldn’t reach the payment page. Try again in a few minutes.",
};

const euros = (cents: number) => `€${(cents / 100).toLocaleString("en-GB")}`;

/** An amount, month or year, an email address, then on to Mollie. */
export function SupportForm({
  options,
  yearly,
  from = null,
  byEmail = false,
}: {
  options: Option[];
  yearly: boolean;
  /** the essay they came from, to go back to */
  from?: string | null;
  /** she sends essays by email: supporters can get them whole */
  byEmail?: boolean;
}) {
  const [monthly, setMonthly] = useState((options.find((o) => o.monthly === 5) ?? options[Math.floor((options.length - 1) / 2)]).monthly);
  const [period, setPeriod] = useState<Period>("month");
  const [email, setEmail] = useState("");
  // they tick it themselves: a box that is ticked for them isn't a yes
  const [essays, setEssays] = useState(false);
  const [trap, setTrap] = useState("");
  const [error, setError] = useState<keyof typeof ERRORS | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [pending, start] = useTransition();
  const chosen = options.find((o) => o.monthly === monthly) ?? options[0];

  return (
    <form
      noValidate
      className="mt-8 flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        if (!email.trim()) return setError("empty");
        setError(null);
        start(async () => {
          const result = await startSupportAction(email, chosen.monthly, period, trap, from, byEmail && essays).catch(() => ({ error: "failed" as const }));
          if ("url" in result) {
            setLeaving(true);
            window.location.assign(result.url);
          } else setError(result.error);
        });
      }}
    >
      {yearly && (
        <div role="group" aria-label="How often" className="flex w-fit gap-0.5 rounded-lg bg-muted p-1">
          {(["month", "year"] as const).map((p) => (
            <button
              key={p}
              type="button"
              aria-pressed={period === p}
              onClick={() => setPeriod(p)}
              className={`h-8 rounded-md px-3 text-[13.5px] font-medium transition-colors ${
                period === p ? "bg-background text-foreground shadow-sm ring-1 ring-border" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {p === "month" ? "Monthly" : "Yearly, two months free"}
            </button>
          ))}
        </div>
      )}
      <fieldset>
        <legend className="sr-only">Amount</legend>
        <div className="grid grid-flow-col auto-cols-fr gap-2">
          {options.map((o) => (
            <label
              key={o.monthly}
              className="flex cursor-pointer flex-col items-center rounded-2xl border bg-card py-4 transition-[border-color,box-shadow] hover:border-field-border-hover has-checked:border-foreground has-checked:ring-1 has-checked:ring-foreground has-focus-visible:ring-3 has-focus-visible:ring-ring/35"
            >
              <input type="radio" name="amount" value={o.monthly} checked={monthly === o.monthly} onChange={() => setMonthly(o.monthly)} className="sr-only" />
              <span className="font-serif text-[28px] leading-none tracking-[-0.02em]">{euros(o[period])}</span>
              <span className="mt-1.5 text-[13px] text-muted-foreground">a {period}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="grid gap-2">
        <Label htmlFor="support-email">Your email</Label>
        <Input
          id="support-email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            setError(null);
          }}
          placeholder="you@example.com"
          aria-invalid={error === "empty" || error === "address" || undefined}
          aria-describedby="support-note"
        />
        {byEmail && (
          <label className="mt-1 flex cursor-pointer items-start gap-2.5 text-[14.5px] leading-[1.4]">
            <input type="checkbox" checked={essays} onChange={(e) => setEssays(e.target.checked)} className="mt-[2px] size-4 shrink-0 accent-[var(--action)]" />
            <span>
              Send me new essays by email, in full
              <span className="block text-[13px] text-muted-foreground">You can unsubscribe any time without ending your support.</span>
            </span>
          </label>
        )}
      </div>
      {/* people never see or reach this one; bots fill it in */}
      <input type="text" name="website" tabIndex={-1} autoComplete="off" aria-hidden value={trap} onChange={(e) => setTrap(e.target.value)} className="absolute -left-[9999px] size-px opacity-0" />
      <div>
        <Button type="submit" size="lg" disabled={pending || leaving} className="w-full">
          {pending || leaving ? "Opening the payment page…" : `Pay ${euros(chosen[period])} a ${period}`}
        </Button>
        <p id="support-note" role={error ? "alert" : undefined} className={`mt-2.5 text-[13.5px] leading-[1.45] ${error ? "font-medium text-destructive" : "text-ink-2"}`}>
          {error ? ERRORS[error] : "You pay on Mollie’s page next. No account needed."}
        </p>
      </div>
    </form>
  );
}
