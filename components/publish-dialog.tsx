"use client";

import Link from "next/link";
import { useState } from "react";
import { OverlayShell } from "@/components/overlay-shell";
import { SwitchRow } from "@/components/switch-row";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { EmailChoice } from "@/lib/email/choice";
import type { Visibility } from "@/lib/privacy";

export type PublishChoice = {
  /** ISO time to publish at; null = now */
  at: string | null;
  email: boolean;
};

/** A Date as the value of a datetime-local field, in her own time zone. */
function fieldValue(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function tomorrowMorning(): Date {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(8, 0, 0, 0);
  return d;
}

/** The last step before an essay goes out: who sees it, when, and by email or not. */
export function PublishDialog({
  audience,
  onAudience,
  email,
  schedule,
  busy,
  error,
  onClose,
  onPublish,
  onUnschedule,
}: {
  audience: Visibility;
  onAudience: (next: Visibility) => void;
  /** null = essays by email is off */
  email: EmailChoice | null;
  schedule: { at: string; email: boolean } | null;
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onPublish: (choice: PublishChoice) => void;
  onUnschedule: () => void;
}) {
  const [later, setLater] = useState(schedule != null);
  const [when, setWhen] = useState(() => fieldValue(schedule ? new Date(schedule.at) : tomorrowMorning()));
  const [wantsEmail, setWantsEmail] = useState(schedule ? schedule.email : true);

  const forEveryone = audience === "public";
  const enough = email != null && (email.left == null || email.left >= email.readers);
  const canEmail = email != null && email.readers > 0 && forEveryone;
  const sending = canEmail && wantsEmail && (later || enough);
  const at = new Date(when);
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone.replace(/_/g, " ");

  return (
    <OverlayShell label="Publish this essay" onClose={onClose}>
      <form
        className="flex flex-col gap-5 p-2"
        onSubmit={(e) => {
          e.preventDefault();
          onPublish({ at: later ? (Number.isNaN(at.getTime()) ? "invalid" : at.toISOString()) : null, email: sending });
        }}
      >
        <h2 className="font-serif text-[30px] leading-none tracking-[-0.022em]">{schedule ? "Scheduled" : "Publish"}</h2>

        <Choice
          label="Who sees it"
          value={audience === "public" ? "public" : "private"}
          options={[
            { value: "private", label: "Followers" },
            { value: "public", label: "Everyone" },
          ]}
          onChange={(v) => onAudience(v as Visibility)}
        />

        <div className="grid gap-2">
          <Choice
            label="When"
            value={later ? "later" : "now"}
            options={[
              { value: "now", label: "Now" },
              { value: "later", label: "Pick a time" },
            ]}
            onChange={(v) => setLater(v === "later")}
          />
          {later && (
            <>
              <Input
                type="datetime-local"
                size="md"
                required
                aria-label="Day and time"
                value={when}
                min={fieldValue(new Date())}
                onChange={(e) => setWhen(e.target.value)}
                className="w-fit"
              />
              <p className="text-xs text-muted-foreground">Your time, {zone}. Until then it&rsquo;s a draft you can still edit.</p>
            </>
          )}
        </div>

        {email && (
          <SwitchRow
            name="email"
            checked={sending}
            disabled={!canEmail || (!later && !enough)}
            onChange={setWantsEmail}
            title={email.readers > 0 ? `Email it to ${email.readers.toLocaleString("en-GB")} ${email.readers === 1 ? "reader" : "readers"}` : "Email it"}
            description={
              email.readers === 0
                ? "Nobody has signed up for your essays by email yet."
                : !forEveryone
                  ? "Only essays for everyone can go by email, since a forwarded email can’t be taken back."
                  : !enough
                    ? `You have ${email.left} emails left this month.${later ? " If that’s still so when it publishes, the email waits." : " You can still publish."}`
                    : later
                      ? "It goes out when the essay is published."
                      : "It waits 10 minutes, so you can still stop it. After that it can’t be taken back."
            }
          />
        )}
        {email && !enough && canEmail && (
          <Link href="/settings/email" className="-mt-3 w-fit text-xs font-medium underline underline-offset-4">
            See this month&rsquo;s emails
          </Link>
        )}

        {error && (
          <p role="alert" className="text-sm font-medium text-destructive">
            {error}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-end gap-2">
          {schedule && (
            <Button type="button" variant="ghost" disabled={busy} onClick={onUnschedule} className="mr-auto">
              Don&rsquo;t publish
            </Button>
          )}
          <Button type="button" variant="ghost" onClick={onClose} disabled={busy}>
            {schedule ? "Close" : "Cancel"}
          </Button>
          <Button type="submit" disabled={busy}>
            {busy ? "One moment…" : later ? (schedule ? "Save" : "Schedule") : "Publish now"}
          </Button>
        </div>
      </form>
    </OverlayShell>
  );
}

/** One question with its answers side by side. */
function Choice({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex items-center justify-between gap-4">
      <span className="text-sm font-medium">{label}</span>
      <span className="flex gap-0.5 rounded-lg bg-muted p-1">
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            aria-pressed={value === o.value}
            onClick={() => onChange(o.value)}
            className={`h-8 rounded-md px-3 text-[13.5px] font-medium transition-colors ${
              value === o.value ? "bg-background text-foreground shadow-sm ring-1 ring-border" : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {o.label}
          </button>
        ))}
      </span>
    </div>
  );
}
