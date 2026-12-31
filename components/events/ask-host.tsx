"use client";

import { useState, useTransition } from "react";
import { askHostAction } from "@/app/events/actions";
import { B, bigButton, EventSheet, Field, Problem } from "@/components/events/parts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

const PROBLEMS = {
  name: "Write your name.",
  email: "Check the email address. It should look like name@example.org.",
  text: "Write your question.",
  wait: "Too many questions at once. Try again in an hour.",
  failed: "That didn’t send. What you wrote is still here, so try again.",
} as const;

/** A question about the event, sent to her by email without showing her address. */
export function AskHost({ slug, host }: { slug: string; host: string }) {
  const [open, setOpen] = useState(false);
  const [sent, setSent] = useState(false);
  const [form, setForm] = useState({ name: "", email: "", text: "" });
  const [problem, setProblem] = useState<keyof typeof PROBLEMS | null>(null);
  const [busy, start] = useTransition();
  const set = (key: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [key]: e.target.value });
  const send = () =>
    start(async () => {
      const done = await askHostAction(slug, form).catch(() => "failed" as const);
      setProblem(done === "sent" ? null : done);
      if (done === "sent") {
        setSent(true);
        setForm({ ...form, text: "" });
      }
    });
  return (
    <>
      <button
        type="button"
        onClick={() => {
          setSent(false);
          setProblem(null);
          setOpen(true);
        }}
        className="underline underline-offset-[3px] hover:text-foreground"
      >
        Write to {host}
      </button>
      {open && (
        <EventSheet title={sent ? "It’s sent" : `Write to ${host}`} onClose={() => setOpen(false)}>
          {sent ? (
            <p className={B} role="status">
              {host} answers by email, to {form.email.trim()}.
            </p>
          ) : (
            <form
              className="grid gap-4"
              noValidate
              onSubmit={(e) => {
                e.preventDefault();
                send();
              }}
            >
              <Field label="Your question">
                <Textarea value={form.text} onChange={set("text")} maxLength={2000} className="min-h-[92px]" />
              </Field>
              <Field label="Name">
                <Input value={form.name} onChange={set("name")} autoComplete="name" maxLength={80} />
              </Field>
              <Field label="Email">
                <Input value={form.email} onChange={set("email")} type="email" autoComplete="email" autoCapitalize="none" maxLength={254} />
              </Field>
              {problem && <Problem>{PROBLEMS[problem]}</Problem>}
              <Button type="submit" size="lg" className={bigButton} disabled={busy}>
                {busy ? "Sending…" : "Send"}
              </Button>
            </form>
          )}
        </EventSheet>
      )}
    </>
  );
}
