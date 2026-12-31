import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LeaveGroup, PaceChoice, SignOut } from "@/app/groups/membership";
import { signedIn } from "@/app/groups/signed-in";
import { AppHeader } from "@/components/app-header";
import { buttonVariants } from "@/components/ui/button";
import { config } from "@/lib/config";
import { emailsAreShort } from "@/lib/group-mail";
import { getGroup, getMember } from "@/lib/groups";
import { emailMemberByToken } from "@/lib/groups-by-email";
import { getProfile } from "@/lib/profile";
import Link from "next/link";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Your membership", robots: { index: false, follow: false }, referrer: "no-referrer" };

/** How often the emails come, and leaving. From the link in any email, so it works signed out, and then says nothing about who they are. */
export default async function Page({ params }: { params: Promise<{ id: string; token: string }> }) {
  const { id, token } = await params;
  const group = getGroup(id);
  if (!group) notFound();
  const member = emailMemberByToken(group.id, token);
  const here = member && getMember(group.id, member.actor_uri);
  const own = member != null && (await signedIn(group.id))?.email.id === member.id;
  return (
    <>
      <AppHeader handle={config.displayHandle} me={getProfile()} bare folio={{ section: "Group" }} />
      <main className="mx-auto flex max-w-[520px] flex-col gap-8 px-5 pt-8 pb-24 sm:pt-14">
        {!member || !here || here.state === "blocked" ? (
          <div>
            <h1 className="font-display text-[32px] leading-[1.08] tracking-[-0.02em]">This link doesn&rsquo;t work any more.</h1>
            <p className="mt-3 text-[15.5px] text-ink-2">Maybe you&rsquo;ve left the group. Then you won&rsquo;t get any more emails from it.</p>
          </div>
        ) : (
          <>
            <div>
              <h1 className="font-display text-[32px] leading-[1.08] tracking-[-0.02em]">{group.name}</h1>
              {own && (
                <p className="mt-2 text-[15px] break-words text-ink-2">
                  You&rsquo;re {member.name}, with {member.email}.
                </p>
              )}
            </div>
            <PaceChoice groupId={group.id} token={token} initial={member.pace} short={emailsAreShort()} />
            <LeaveGroup groupId={group.id} token={token} name={group.name} own={own} />
            <div className="flex flex-wrap gap-2 border-t pt-6">
              <Link href={`/groups/${group.id}`} className={buttonVariants({ variant: "secondary" })}>
                Go to the group
              </Link>
              {own && <SignOut groupId={group.id} />}
            </div>
          </>
        )}
      </main>
    </>
  );
}
