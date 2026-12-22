"use client";

import type { ReactNode } from "react";
import { saveSupportAction } from "@/app/support/actions";
import { SaveForm } from "@/components/setting-controls";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

type Props = {
  settings: { on: boolean; text: string; amounts: number[]; yearly: boolean; seller: string };
  /** it has been set up, so its switch is in Settings > Features; until then this form ends with "Save and turn on" */
  done: boolean;
  /** it can be opened now: Community and email are there */
  canOpen: boolean;
  limits: { text: number; seller: number };
  error?: string;
};

/** What readers see on the support page. */
export function SupportSettingsForm({ settings, done, canOpen, limits, error }: Props) {
  const note = (bad: boolean) => `text-xs ${bad ? "font-medium text-destructive" : "text-muted-foreground"}`;
  const fields: ReactNode = (
    <>
      <div className="grid gap-1.5">
        <Label htmlFor="text">Why support you</Label>
        <Textarea id="text" name="text" defaultValue={settings.text} maxLength={limits.text} placeholder="What their money helps you do" />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="amounts">Euros a month</Label>
        <Input id="amounts" name="amounts" defaultValue={settings.amounts.join(", ")} aria-invalid={error === "amounts" || undefined} className="max-w-[220px]" />
        <p className={note(error === "amounts")}>Up to four whole amounts, from 3 to 500. Mollie&rsquo;s fee takes a big part of small ones.</p>
      </div>
      <label className="flex cursor-pointer items-start gap-2.5">
        <input type="checkbox" name="yearly" value="1" defaultChecked={settings.yearly} className="mt-0.5 size-[18px] accent-action" />
        <span>
          <span className="block text-sm font-medium">Offer yearly too</span>
          <span className="mt-0.5 block text-xs text-muted-foreground">A year costs ten months, so €5 a month is €50 a year.</span>
        </span>
      </label>
      <div className="grid gap-1.5">
        <Label htmlFor="seller">Your business</Label>
        <Textarea id="seller" name="seller" defaultValue={settings.seller} maxLength={limits.seller} aria-invalid={error === "seller" || undefined} placeholder={"Business name\nAddress\nEmail\nRegistration or VAT number"} className="min-h-[110px]" />
        <p className={note(error === "seller")}>
          {error === "seller" ? "Fill this in before you turn support on. " : ""}Shown on the support page and on receipts, because readers have a
          right to know who they pay. You&rsquo;re the seller, so tax and VAT are yours to handle.
        </p>
      </div>
    </>
  );
  if (done) {
    return (
      <SaveForm action={saveSupportAction} className="pt-4">
        {fields}
      </SaveForm>
    );
  }
  return (
    <form action={saveSupportAction} className="flex flex-col gap-5 pt-4">
      {fields}
      <div className="flex flex-wrap gap-2">
        {canOpen && (
          <Button type="submit" name="open" value="1">
            Save and turn on
          </Button>
        )}
        <Button type="submit" variant="secondary">
          Save for later
        </Button>
      </div>
    </form>
  );
}
