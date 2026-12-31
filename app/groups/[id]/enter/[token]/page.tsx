import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { EnterCard } from "@/app/groups/enter-card";
import { signedIn } from "@/app/groups/signed-in";
import { GroupCover } from "@/app/groups/ui";
import { AppHeader } from "@/components/app-header";
import { config } from "@/lib/config";
import { getGroup, getMember, groupCover, isMembersOnly } from "@/lib/groups";
import { memberByLink } from "@/lib/groups-by-email";
import { getProfile } from "@/lib/profile";

export const dynamic = "force-dynamic";
// the address signs someone in: keep it out of search and out of referrers
export const metadata: Metadata = { title: "Join the group", robots: { index: false, follow: false }, referrer: "no-referrer" };

/** Behind the link in the email. Opening it does nothing: mail scanners open links too. */
export default async function Page({ params }: { params: Promise<{ id: string; token: string }> }) {
  const { id, token } = await params;
  const group = getGroup(id);
  if (!group) notFound();
  const owner = getProfile();
  const member = memberByLink(group.id, token);
  // the same email opened again, where they're already in
  if (!member && (await signedIn(group.id))) redirect(`/groups/${group.id}`);
  const known = member != null && getMember(group.id, member.actor_uri) != null;
  return (
    <>
      <AppHeader handle={config.displayHandle} me={owner} bare folio={{ section: "Group" }} />
      <main className="mx-auto flex max-w-[480px] flex-col gap-6 px-5 pt-8 pb-24 sm:pt-14">
        <GroupCover name={group.name} cover={groupCover(group)?.url} />
        <EnterCard
          groupId={group.id}
          token={token}
          group={group.name}
          host={owner.name || config.displayHandle}
          approve={group.join_mode === "approve" || isMembersOnly(group)}
          who={member && { first: member.name.split(/\s+/)[0], email: member.email, known }}
        />
      </main>
    </>
  );
}
