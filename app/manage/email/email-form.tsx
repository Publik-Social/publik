"use client";

import { saveEmailSettingsAction } from "@/app/actions";
import { SaveForm } from "@/components/setting-controls";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/** Where replies to emailed essays go. */
export function EmailForm({ replyTo, replyError }: { replyTo: string; replyError: boolean }) {
  return (
    <SaveForm action={saveEmailSettingsAction} className="pt-4">
      <div className="grid gap-1.5">
        <Label htmlFor="reply_to">Replies go to</Label>
        <Input id="reply_to" name="reply_to" type="email" defaultValue={replyTo} placeholder="Leave empty for no replies" aria-invalid={replyError || undefined} />
        <p className={`text-xs ${replyError ? "font-medium text-destructive" : "text-muted-foreground"}`}>
          {replyError ? "That doesn’t look like an email address." : "Everyone who gets your essays can see this address."}
        </p>
      </div>
    </SaveForm>
  );
}
