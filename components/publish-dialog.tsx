"use client";

import Link from "next/link";
import { useState } from "react";
import { previewEmailAction } from "@/app/manage/email/design/actions";
import { EmailPreview } from "@/components/email-preview";
import { SendTestEmail } from "@/components/send-test-email";
import { OverlayShell } from "@/components/overlay-shell";
import { SwitchRow } from "@/components/switch-row";
import { Button } from "@/components/ui/button";
import { DateField, TimeField } from "@/components/ui/date-time";
import type { EmailChoice } from "@/lib/email/choice";
import type { EssayAudience } from "@/lib/privacy";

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
  supporters,
  email,
  schedule,
  busy,
  error,
  onClose,
  onPublish,
  onUnschedule,
  onSave,
}: {
  audience: EssayAudience;
  onAudience: (next: EssayAudience) => void;
  /** whether an essay can be for supporters: "test" = only she can pay so far */
  supporters: "live" | "test" | "moved" | null;
  /** null = essays by email is off */
  email: EmailChoice | null;
  schedule: { at: string; email: boolean } | null;
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onPublish: (choice: PublishChoice) => void;
  onUnschedule: () => void;
  /** saves the essay as it is now and gives its id, or null when that failed */
  onSave: () => Promise<string | null>;
}) {
  // null = closed, "" = on its way
  const [look, setLook] = useState<string | null>(null);
  const [lookFailed, setLookFailed] = useState(false);
  const [later, setLater] = useState(schedule != null);
  const [when, setWhen] = useState(() => fieldValue(schedule ? new Date(schedule.at) : tomorrowMorning()));
  const [wantsEmail, setWantsEmail] = useState(schedule ? schedule.email : true);

  const paid = audience === "supporters";
  const followersOnly = audience === "private";
  const enough = email != null && (email.left == null || email.left >= email.readers);
  const canEmail = email != null && email.readers > 0 && !followersOnly;
  const sending = canEmail && wantsEmail && (later || enough);
  const [day, time] = when.split("T");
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

        <div className="grid gap-2">
          <Choice
            label="Who sees it"
            value={audience}
            options={[
              { value: "private", label: "Followers" },
              { value: "public", label: "Everyone" },
              ...(supporters || paid ? [{ value: "supporters", label: "Supporters" }] : []),
            ]}
            onChange={(v) => onAudience(v as EssayAudience)}
          />
          {paid && (
            <p className="text-[13px] leading-relaxed text-muted-foreground">
              Supporters read all of it. Everyone else gets the opening, down to the line in the essay. Close this to move the line.
              {supporters === "test" && " Support is in test mode, so for now nobody else can pay to read on."}
              {supporters === "moved" && " Your supporters are those who came from Substack. Set up Support to take new ones."}
              {supporters === null && " Support is off, so nobody new can pay to read on."}
            </p>
          )}
        </div>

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
              <div className="flex gap-2">
                <div className="min-w-0 flex-1 sm:max-w-[230px]">
                  <DateField size="md" aria-label="Day" value={day} min={fieldValue(new Date()).slice(0, 10)} onChange={(v) => setWhen(`${v}T${time}`)} />
                </div>
                <div className="w-[104px]">
                  <TimeField size="md" aria-label="Time" value={time} onChange={(v) => setWhen(`${day}T${v}`)} />
                </div>
              </div>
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
                : followersOnly
                  ? "Not for followers-only essays."
                  : !enough
                    ? `You have ${email.left} emails left this month.${later ? " If that’s still so when it publishes, the email waits." : " You can still publish."}`
                    : `${paid ? split(email) : ""}${
                        later ? "It goes out when the essay is published." : "It waits 10 minutes, so you can still stop it. After that it can’t be taken back."
                      }`
            }
          />
        )}
        {email && !enough && canEmail && (
          <Link href="/manage/email" className="-mt-3 w-fit text-xs font-medium underline underline-offset-4">
            See this month&rsquo;s emails
          </Link>
        )}

        {email && !followersOnly && (
          <div className="flex flex-col gap-4">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="w-fit"
              aria-expanded={look != null}
              onClick={async () => {
                if (look != null) return setLook(null);
                setLookFailed(false);
                setLook("");
                const post = await onSave();
                const seen = post ? await previewEmailAction({ post }).catch(() => null) : null;
                setLookFailed(!seen);
                // closed again while it was on its way
                setLook((now) => (now == null ? null : (seen?.html ?? null)));
              }}
            >
              {look === "" ? "One moment…" : look != null ? "Hide the email" : "See the email"}
            </Button>
            {lookFailed && (
              <p role="alert" className="text-xs font-medium text-destructive">
                The email couldn&rsquo;t be shown. Try again.
              </p>
            )}
            {look && (
              <>
                <EmailPreview html={look} height={440} />
                <SendTestEmail
                  to={email.testTo}
                  what={async () => {
                    const post = await onSave();
                    return post ? { post } : null;
                  }}
                />
              </>
            )}
          </div>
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

/** Who gets which email of an essay for supporters. */
function split({ readers, supporters }: EmailChoice): string {
  const n = (count: number) => count.toLocaleString("en-GB");
  if (supporters === 0) return "They get the opening and a link. ";
  if (supporters === readers) return "All of them are supporters, so they get the whole essay. ";
  const others = readers - supporters;
  return `${n(supporters)} ${supporters === 1 ? "supporter gets" : "supporters get"} the whole essay. ${n(others)} ${others === 1 ? "other gets" : "others get"} the opening and a link. `;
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
    <div role="group" aria-label={label} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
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
