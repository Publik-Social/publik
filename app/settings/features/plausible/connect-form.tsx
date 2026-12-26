"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { connectPlausibleAction, type PlausibleResult } from "@/app/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type Problem = "site" | "server" | "unreachable";

const ERRORS: Record<Problem, string> = {
  site: "That doesn’t look like a site’s name. It looks like example.com.",
  server: "That doesn’t look like a web address. It starts with https://.",
  unreachable: "Plausible didn’t answer, so nothing is saved. Try again in a few minutes.",
};

function Note({ id, error, children }: { id: string; error: string | null; children: React.ReactNode }) {
  return (
    <p id={id} role={error ? "alert" : undefined} className={`text-xs ${error ? "font-medium text-destructive" : "text-muted-foreground"}`}>
      {error ?? children}
    </p>
  );
}

/** The site's name in Plausible, and where Plausible runs. Connecting sends one visit, to see that it arrives. */
export function ConnectForm({ site, server, label }: { site: string; server: string; label: string }) {
  const router = useRouter();
  const [result, setResult] = useState<PlausibleResult | null>(null);
  const [pending, start] = useTransition();
  const at = (problem: Problem) => (result === problem ? ERRORS[problem] : null);
  return (
    <form
      noValidate
      className="flex flex-col gap-5 pt-4"
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        setResult(null);
        start(async () => {
          const answer = await connectPlausibleAction(data).catch(() => "unreachable" as const);
          if (answer === "counted" || answer === "dropped") router.push(`/settings/features/plausible?test=${answer}`);
          else setResult(answer);
        });
      }}
    >
      <div className="grid gap-1.5">
        <Label htmlFor="site">Your site in Plausible</Label>
        <Input id="site" name="site" defaultValue={site} autoCapitalize="off" autoCorrect="off" spellCheck={false} aria-invalid={result === "site" || undefined} aria-describedby="site-note" />
        <Note id="site-note" error={at("site")}>
          Exactly as you added it there.
        </Note>
      </div>
      <details open={Boolean(server) || undefined}>
        <summary className="cursor-pointer text-sm font-medium">I run Plausible on my own server</summary>
        <div className="grid gap-1.5 pt-3">
          <Label htmlFor="server">Its address</Label>
          <Input id="server" name="server" type="url" defaultValue={server} placeholder="https://plausible.example.com" autoCapitalize="off" spellCheck={false} aria-invalid={result === "server" || undefined} aria-describedby="server-note" />
          <Note id="server-note" error={at("server")}>
            Leave this empty if you use plausible.io.
          </Note>
        </div>
      </details>
      <div>
        <Button type="submit" disabled={pending}>
          {pending ? "Sending a test visit…" : label}
        </Button>
      </div>
      {result === "unreachable" && (
        <p role="alert" className="text-xs font-medium text-destructive">
          {ERRORS.unreachable}
        </p>
      )}
    </form>
  );
}
