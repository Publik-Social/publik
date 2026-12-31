"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { connectEmailAction, saveWebhookSecretAction, type ConnectResult } from "@/app/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type Problem = Exclude<ConnectResult, "ok">;

const ERRORS: Record<Problem, string> = {
  key: "Lettermint doesn’t accept that token. Copy it again from API tokens in your project; it’s only shown once, so you may need a new one.",
  from: "That doesn’t look like an email address.",
  to: "That doesn’t look like an email address.",
  refused: "Lettermint won’t send from that address. Check that its domain shows as verified in Lettermint, then try again.",
  unreachable: "Lettermint didn’t answer. Try again in a few minutes.",
};
const FIELD: Partial<Record<Problem, string>> = { key: "key", from: "from", to: "to", refused: "from" };

function Note({ id, error, children }: { id: string; error: string | null; children: React.ReactNode }) {
  return (
    <p id={id} role={error ? "alert" : undefined} className={`text-xs ${error ? "font-medium text-destructive" : "text-muted-foreground"}`}>
      {error ?? children}
    </p>
  );
}

/** Token, sender and where the test goes. What she typed stays when something is wrong. */
export function ConnectForm({ from, to, example, label }: { from: string; to: string; example: string; label: string }) {
  const router = useRouter();
  const [problem, setProblem] = useState<Problem | null>(null);
  const [sent, setSent] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const at = (field: string) => (problem && FIELD[problem] === field ? ERRORS[problem] : null);
  return (
    <form
      noValidate
      className="flex flex-col gap-5 pt-4"
      onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const data = new FormData(form);
        setProblem(null);
        setSent(null);
        start(async () => {
          const result = await connectEmailAction(data).catch(() => "unreachable" as const);
          if (result !== "ok") return setProblem(result);
          (form.elements.namedItem("key") as HTMLInputElement).value = "";
          setSent(String(data.get("to")).trim());
          router.refresh();
        });
      }}
    >
      <div className="grid gap-1.5">
        <Label htmlFor="key">API token from Lettermint</Label>
        <Input id="key" name="key" type="password" autoComplete="off" spellCheck={false} aria-invalid={Boolean(at("key")) || undefined} aria-describedby="key-note" />
        <Note id="key-note" error={at("key")}>
          It stays on your server, and is left out when you download everything.
        </Note>
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="from">Send essays from</Label>
        <Input id="from" name="from" type="email" defaultValue={from} placeholder={example} aria-invalid={Boolean(at("from")) || undefined} aria-describedby="from-note" />
        <Note id="from-note" error={at("from")}>
          Any name you like, at the domain you added in Lettermint.
        </Note>
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="to">Your own email address</Label>
        <Input id="to" name="to" type="email" autoComplete="email" defaultValue={to} placeholder="you@example.com" aria-invalid={Boolean(at("to")) || undefined} aria-describedby="to-note" />
        <Note id="to-note" error={at("to")}>
          We send a test there now. Readers never see it.
        </Note>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={pending}>
          {pending ? "Sending a test…" : label}
        </Button>
        <span role="status" className="text-sm text-ink-2">
          {sent && `Saved. A test is on its way to ${sent}.`}
        </span>
      </div>
      {problem === "unreachable" && (
        <p role="alert" className="text-xs font-medium text-destructive">
          {ERRORS.unreachable}
        </p>
      )}
    </form>
  );
}

/** The webhook's signing secret, so nobody else can take people off her list. */
export function SecretForm() {
  const [bad, setBad] = useState(false);
  const [pending, start] = useTransition();
  return (
    <form
      noValidate
      className="grid gap-1.5 pt-4"
      onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget;
        start(async () => {
          const ok = await saveWebhookSecretAction(new FormData(form)).catch(() => false);
          setBad(!ok);
          if (ok) form.reset();
        });
      }}
    >
      <Label htmlFor="secret">Signing secret</Label>
      <div className="flex gap-2">
        <Input id="secret" name="secret" type="password" autoComplete="off" spellCheck={false} placeholder="whsec_…" aria-invalid={bad || undefined} aria-describedby="secret-note" />
        <Button type="submit" size="lg" disabled={pending}>
          {pending ? "Saving…" : "Save"}
        </Button>
      </div>
      <Note id="secret-note" error={bad ? "That isn’t a signing secret. It starts with whsec_." : null}>
        It starts with whsec_. It’s left out when you download everything.
      </Note>
    </form>
  );
}
