import { redirect } from "next/navigation";
import SettingsForm from "./settings-form";
import { SettingsShell } from "@/components/settings-shell";
import { config } from "@/lib/config";
import { isAuthed } from "@/lib/auth";
import { getProfile } from "@/lib/profile";
import { approvalSwitch, countFollowRequests } from "@/lib/follow-requests";
import { showSensitive } from "@/lib/sensitive";
import { readLanguages } from "@/lib/languages";
import { defaultVisibility } from "@/lib/privacy";

/** Settings > Profile: her identity (name, bio, avatar), the actor behind the handle, and who sees what. */
export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  const { saved, error } = await searchParams;
  if (!(await isAuthed())) redirect("/login");
  const profile = getProfile();
  return (
    <SettingsShell current="profile">
      <section aria-label="Your page">
        <SettingsForm
          initialName={profile.name}
          initialTagline={profile.tagline}
          initialBio={profile.bio}
          initialAvatarUrl={profile.avatarUrl}
          initialHeaderUrl={profile.headerUrl}
          initialFields={profile.fields}
          initialLocked={approvalSwitch()}
          initialShowSensitive={showSensitive()}
          initialReadLanguages={readLanguages()}
          initialAudience={defaultVisibility()}
          pendingRequests={countFollowRequests()}
          headerError={error === "header"}
          handle={config.displayHandle}
          justSaved={saved === "1"}
          avatarError={error === "avatar"}
        />
      </section>
      <p className="text-xs text-muted-foreground">
        Your address, {config.displayHandle}, is how people follow you from other apps. It comes with the install, not
        this form.
      </p>
    </SettingsShell>
  );
}
