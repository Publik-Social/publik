"use client";

import { useState } from "react";
import { saveSupportAction } from "@/app/support/actions";
import { SwitchRow } from "@/components/switch-row";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

type Props = {
  settings: { on: boolean; text: string; amounts: number[]; yearly: boolean; seller: string };
  limits: { text: number; seller: number };
  saved: boolean;
  error?: string;
};

/** What readers see on the support page, and the switch that opens it. */
export function SupportSettingsForm({ settings, limits, saved, error }: Props) {
  const [on, setOn] = useState(settings.on);
  const [yearly, setYearly] = useState(settings.yearly);
  const note = (bad: boolean) => `text-xs ${bad ? "font-medium text-destructive" : "text-muted-foreground"}`;
  return (
    <form id="page" action={saveSupportAction} className="flex scroll-mt-24 flex-col gap-5 border-t pt-5">
      <SwitchRow
        name="on"
        checked={on}
        onChange={setOn}
        title="Take support"
        description="A Support button on your page, under your essays and in essay emails. Turning it off stops new support; people who already pay go on until they cancel."
      />
      <div className="grid gap-2">
        <Label htmlFor="text">Why support you</Label>
        <Textarea id="text" name="text" defaultValue={settings.text} maxLength={limits.text} placeholder="What their money helps you do" />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="amounts">Euros a month</Label>
        <Input id="amounts" name="amounts" defaultValue={settings.amounts.join(", ")} aria-invalid={error === "amounts" || undefined} className="max-w-[220px]" />
        <p className={note(error === "amounts")}>Up to four whole amounts, from 3 to 500. Mollie&rsquo;s fee takes a big part of small ones.</p>
      </div>
      <SwitchRow name="yearly" checked={yearly} onChange={setYearly} title="Offer yearly too" description="A year costs ten months, so €5 a month is €50 a year." />
      <div className="grid gap-2">
        <Label htmlFor="seller">Your business</Label>
        <Textarea id="seller" name="seller" defaultValue={settings.seller} maxLength={limits.seller} aria-invalid={error === "seller" || undefined} placeholder={"Business name\nAddress\nEmail\nRegistration or VAT number"} className="min-h-[110px]" />
        <p className={note(error === "seller")}>
          {error === "seller" ? "Fill this in before you turn support on. " : ""}Shown on the support page and on receipts, because readers have a
          right to know who they pay. You&rsquo;re the seller, so tax and VAT are yours to handle.
        </p>
      </div>
      <div className="flex items-center gap-3">
        <Button type="submit">Save changes</Button>
        {saved && <span className="text-xs font-medium text-emerald-700 dark:text-emerald-300">Saved.</span>}
      </div>
    </form>
  );
}
