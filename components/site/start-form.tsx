"use client";

import { useActionState } from "react";
import { startAction, type StartState } from "@/app/start/actions";

const empty: StartState = { values: { username: "", address: "", email: "" }, errors: {} };

function Field({
  name, label, hint, error, value, prefix, suffix, type = "text", ...rest
}: {
  name: string; label: string; hint: string; error?: string; value: string; prefix?: string; suffix?: string; type?: string;
} & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div>
      <label htmlFor={name} className="mb-1.5 block text-[14px] font-medium">{label}</label>
      <div className="flex items-center overflow-hidden rounded-xl border bg-background focus-within:ring-2 focus-within:ring-highlight/60">
        {prefix && <span className="pl-3 text-[16px] text-muted-foreground">{prefix}</span>}
        <input
          id={name} name={name} type={type} defaultValue={value} aria-invalid={!!error} aria-describedby={`${name}-h`}
          className="min-w-0 flex-1 bg-transparent px-3 py-3 text-[16px] outline-none data-[pre=true]:pl-1" data-pre={!!prefix}
          {...rest}
        />
        {suffix && <span className="pr-3 text-[16px] whitespace-nowrap text-muted-foreground">{suffix}</span>}
      </div>
      <p id={`${name}-h`} className={`mt-1.5 text-[13.5px] leading-snug ${error ? "text-destructive" : "text-muted-foreground"}`}>
        {error ?? hint}
      </p>
    </div>
  );
}

export function StartForm({ domain }: { domain: string }) {
  const [state, action, pending] = useActionState(startAction, empty);
  const { values: v, errors: e } = state;
  return (
    <form action={action} noValidate className="surface flex flex-col gap-5 p-6">
      <Field name="username" label="Username" prefix="@" value={v.username} error={e.username} maxLength={30}
        autoComplete="username" autoCapitalize="none" spellCheck={false} required
        hint="Your name, a nickname, anything you like. Letters, numbers and underscores." />
      <Field name="address" label="Address" suffix={`.${domain}`} value={v.address} error={e.address} maxLength={30}
        autoCapitalize="none" spellCheck={false}
        hint="Where your Publik lives. Leave empty to use your username. This is hard to change later, so choose with care." />
      <Field name="email" label="Email" type="email" value={v.email} error={e.email} maxLength={254} autoComplete="email" required
        hint="For your setup link and receipts. Never shared." />
      <p className="absolute -left-[9999px]" aria-hidden>
        <label htmlFor="website">Leave this empty</label>
        <input id="website" name="website" tabIndex={-1} autoComplete="off" />
      </p>
      {e.form && <p className="text-[13.5px] text-destructive">{e.form}</p>}
      <div>
        <button type="submit" disabled={pending}
          className="flex h-[46px] items-center rounded-full bg-primary px-[22px] text-[15px] font-medium text-primary-foreground transition hover:bg-primary/90 disabled:opacity-70">
          Start your free trial
        </button>
        <p className="mt-3.5 text-[13.5px] leading-normal text-muted-foreground">
          Your data is stored in the EU. You can download everything at any time. We never sell it or use it to train AI.
        </p>
      </div>
    </form>
  );
}
