import { redirect } from "next/navigation";
import { createGroupAction } from "@/app/groups/actions";
import { Message } from "@/components/setting-parts";
import { SettingsShell } from "@/components/settings-shell";
import { Button } from "@/components/ui/button";
import { fieldShellClass, Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { isAuthed } from "@/lib/auth";
import { hasCommunity } from "@/lib/community";
import { config } from "@/lib/config";
import { listGroups, MAX_GROUPS } from "@/lib/groups";

export const metadata = { title: "Start your group" };

const ERRORS: Record<string, string> = {
  format: "The address can use 2 to 30 lowercase letters, numbers, - and _.",
  taken: "That address is taken. Try another.",
  name: "Give the group a name.",
  limit: "You can run one group for now.",
};

/** Settings > Features > Groups, the first time: its name, address, subject and rules. */
export default async function NewGroupPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  if (!(await isAuthed())) redirect("/login");
  if (listGroups().length >= MAX_GROUPS) redirect("/manage/groups");
  if (!hasCommunity()) redirect("/settings/features#community");
  const { error } = await searchParams;
  const host = new URL(config.origin).host;
  return (
    <SettingsShell current="features" heading="Start your group" back="/settings/features">
      <div className="flex flex-col gap-6">
        <p className="max-w-[52ch] font-serif text-[18.5px] leading-[1.45] text-ink-2">
          A place for conversation that you host. People join from the app they already use. You choose whether anyone can read it or only members.
        </p>
        {error && ERRORS[error] && <Message bad>{ERRORS[error]}</Message>}
        <form action={createGroupAction} className="flex flex-col gap-5">
          <div className="grid gap-1.5">
            <Label htmlFor="group-name">Name</Label>
            <Input id="group-name" name="name" required maxLength={60} placeholder="Book club" />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="group-id">Address</Label>
            <span className={`${fieldShellClass} flex h-11 items-center font-mono text-[16px] sm:text-[15px]`}>
              <span className="pl-3.5 text-muted-foreground">@</span>
              <input
                id="group-id"
                name="id"
                required
                pattern="[a-z0-9][a-z0-9_\-]{1,29}"
                maxLength={30}
                placeholder="bookclub"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                className="h-full min-w-0 flex-1 bg-transparent px-0.5 outline-none"
              />
              <span className="max-w-[55%] truncate pr-3.5 text-muted-foreground">@{host}</span>
            </span>
            <p className="text-xs text-muted-foreground">People use this to join. You can&rsquo;t change it later.</p>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="group-summary">What it&rsquo;s about</Label>
            <Textarea id="group-summary" name="summary" rows={2} maxLength={500} placeholder="We read one book a month and talk about it here." />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="group-rules">Rules</Label>
            <Textarea id="group-rules" name="rules" rows={3} maxLength={2000} placeholder="Be kind. No spoilers without a warning." />
            <p className="text-xs text-muted-foreground">People see these before they join. You&rsquo;re responsible for what the group shares.</p>
          </div>
          <fieldset className="grid gap-2">
            <legend className="mb-1.5 text-sm font-medium">Who can read it</legend>
            {(
              [
                ["public", "Anyone", "What\u2019s shared can be read on the web. Good for a public club or a community around your work."],
                ["members", "Members only", "You let each person in, and only members see the posts. Private like direct messages, not encrypted."],
              ] as const
            ).map(([value, title, help]) => (
              <label key={value} className={`${fieldShellClass} flex cursor-pointer items-start gap-3 px-3.5 py-3 has-[:checked]:border-foreground/40`}>
                <input type="radio" name="visibility" value={value} defaultChecked={value === "public"} className="mt-1 accent-foreground" />
                <span>
                  <span className="block text-[15px] font-medium">{title}</span>
                  <span className="mt-0.5 block text-xs text-muted-foreground">{help}</span>
                </span>
              </label>
            ))}
          </fieldset>
          <Button type="submit" className="w-fit">
            Start the group
          </Button>
        </form>
      </div>
    </SettingsShell>
  );
}
