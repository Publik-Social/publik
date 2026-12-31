import { redirect } from "next/navigation";
import { SettingsShell } from "@/components/settings-shell";
import { isAuthed } from "@/lib/auth";
import { getShow } from "@/lib/podcast";
import { getProfile } from "@/lib/profile";
import { NewShow } from "./new-show";

export const metadata = { title: "Name your podcast" };

/** Settings > Features > Podcast, the first time: what podcast apps need to know. */
export default async function NewPodcastPage() {
  if (!(await isAuthed())) redirect("/login");
  if (getShow()) redirect("/manage/podcast");
  return (
    <SettingsShell current="features" heading="Name your podcast" back="/settings/features">
      <div className="flex flex-col gap-6">
        <p className="max-w-[52ch] font-serif text-[18.5px] leading-[1.45] text-ink-2">
          Podcast apps show this. You can change it later. It&rsquo;s on your page from the first episode.
        </p>
        <NewShow author={getProfile().name} />
      </div>
    </SettingsShell>
  );
}
