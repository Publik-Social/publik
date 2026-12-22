"use client";

import { useState } from "react";
import { saveEmailSettingsAction } from "@/app/actions";
import { SwitchRow } from "@/components/switch-row";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/** Essays by email on or off, and where replies go. */
export function EmailForm({ on, replyTo, saved, replyError }: { on: boolean; replyTo: string; saved: boolean; replyError: boolean }) {
  const [enabled, setEnabled] = useState(on);
  return (
    <form action={saveEmailSettingsAction} className="flex flex-col gap-5 border-t pt-5">
      <SwitchRow
        name="email_essays"
        checked={enabled}
        onChange={setEnabled}
        title="Essays by email"
        description="The follow box on your page offers new essays by email. When you publish an essay for everyone, you choose whether to email it."
      />
      <div className="grid gap-2">
        <Label htmlFor="reply_to">Replies go to</Label>
        <Input id="reply_to" name="reply_to" type="email" defaultValue={replyTo} placeholder="Leave empty for no replies" aria-invalid={replyError || undefined} />
        <p className={`text-xs ${replyError ? "font-medium text-destructive" : "text-muted-foreground"}`}>
          {replyError ? "That doesn’t look like an email address." : "Everyone who gets your essays can see this address."}
        </p>
      </div>
      <div className="flex items-center gap-3">
        <Button type="submit">Save changes</Button>
        {saved && <span className="text-xs font-medium text-emerald-700 dark:text-emerald-300">Saved.</span>}
      </div>
    </form>
  );
}
