import Link from "next/link";
import { Lock } from "lucide-react";
import { followAction } from "@/app/actions";
import { leaveGroupAction } from "@/app/groups/actions";
import { Input } from "@/components/ui/input";
import { groupRule } from "@/lib/group-audience";
import { myMemberships } from "@/lib/joined-groups";
import { profileHref } from "@/lib/people-href";
import { GroupCover, repliedBy } from "@/app/groups/ui";
import { OwnerLine } from "@/components/owner-line";
import { buttonVariants } from "@/components/ui/button";
import { config } from "@/lib/config";
import { groupCover, isMembersOnly, listGroups, listReplies, listThreads, type Group } from "@/lib/groups";
import { getProfile } from "@/lib/profile";
import { relative } from "@/lib/relative";

const LATEST = 3;

/** The Groups tab on her page: what the group is, how to join, and what she last wrote there. */
export function ProfileGroups({ owner = false, now, joinError = null }: { owner?: boolean; now: number; joinError?: string | null }) {
  const host = (getProfile().name || config.displayHandle).split(/\s+/)[0];
  return (
    <div className="flex flex-col gap-14 pt-3">
      {listGroups().map((group) => (
        <GroupSection key={group.id} group={group} host={host} owner={owner} now={now} />
      ))}
      {owner && <Memberships error={joinError} />}
    </div>
  );
}

/**
 * Only she sees this: groups she joined on other servers (or asked to),
 * each with who sees what she posts there, Write and Leave; and a box to
 * join one by its address. (Anna, 2026-12-23: it was unclear how taking
 * part in someone else's group works.)
 */
function Memberships({ error }: { error: string | null }) {
  const groups = myMemberships();
  return (
    <section aria-labelledby="groups-in" className={listGroups().length > 0 ? "border-t pt-10" : ""}>
      <h2 id="groups-in" className="font-serif text-[28px] leading-none tracking-[-0.02em]">
        Groups you’re in
      </h2>
      <p className="mt-2 max-w-[52ch] text-[14.5px] leading-[1.5] text-ink-2">
        Groups on other servers that you’ve joined. Their posts show up in your home feed, marked with the group’s name. Only you see this list.
      </p>
      {groups.length > 0 && (
        <ul className="mt-5 flex flex-col gap-3">
          {groups.map((g) => {
            const name = g.name || g.handle;
            const href = profileHref(g.handle, g.actorUri) ?? g.actorUri;
            return (
              <li key={g.actorUri} className={g.waiting ? "rounded-(--r-media) border border-dashed px-4 py-3 text-[14px] text-muted-foreground" : "rounded-(--r-media) border bg-card px-4 py-4"}>
                {g.waiting ? (
                  <p>
                    Asked to join <Link href={href} className="font-medium text-foreground hover:underline">{name}</Link>. Waiting for the host.
                  </p>
                ) : (
                  <>
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <Link href={href} className="font-serif text-[21px] leading-tight hover:underline">
                        {name}
                      </Link>
                      <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[12px] font-medium ${g.private ? "bg-warm" : "bg-muted"}`}>
                        {g.private && <Lock className="size-3" strokeWidth={2} />}
                        {g.private ? "Members only" : "Public"}
                      </span>
                    </div>
                    <p className="mt-0.5 font-mono text-[12px] text-muted-foreground">{g.handle}</p>
                    <p className="mt-2 max-w-[60ch] text-[13.5px] leading-[1.5] text-ink-2">{groupRule(g)}</p>
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <Link href={`/compose?to=${encodeURIComponent(g.actorUri)}`} className={buttonVariants({ size: "sm" })}>
                        Write in the group
                      </Link>
                      <form action={leaveGroupAction} className="ml-auto">
                        <input type="hidden" name="actor_uri" value={g.actorUri} />
                        <button type="submit" className={buttonVariants({ variant: "ghost", size: "sm", className: "text-muted-foreground" })}>
                          Leave
                        </button>
                      </form>
                    </div>
                  </>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <form action={followAction} className="mt-6 flex flex-col gap-2">
        <input type="hidden" name="next" value="/?kind=groups" />
        <label htmlFor="join-group" className="text-[14px] font-medium">
          Join a group
        </label>
        <div className="flex gap-2">
          <Input id="join-group" name="handle" required placeholder="Paste a group’s address" autoCapitalize="none" autoCorrect="off" spellCheck={false} className="h-11 flex-1" />
          <button type="submit" className={buttonVariants({ variant: "secondary", className: "h-11" })}>
            Join
          </button>
        </div>
        {error ? (
          <p className="text-[13px] font-medium text-destructive">
            {error === "invalid" ? "That doesn’t look like an address. It looks like @bookclub@maja.publik.social." : "Couldn’t find that group. Check the address and try again."}
          </p>
        ) : (
          <p className="text-[12.5px] text-muted-foreground">Like @bookclub@maja.publik.social. A members-only group asks its host first.</p>
        )}
      </form>
    </section>
  );
}

function GroupSection({ group, host, owner, now }: { group: Group; host: string; owner: boolean; now: number }) {
  // hers first: they say what the group is about, and they're hers to show
  // a members-only group's conversations are for its members
  const threads = !owner && isMembersOnly(group) ? [] : listThreads(group.id);
  const latest = [...threads.filter((t) => t.local_id), ...threads.filter((t) => !t.local_id)].slice(0, LATEST);
  return (
    <section aria-label={group.name}>
      {owner && <OwnerLine href={`/manage/groups/${group.id}`} />}
      <GroupCover name={group.name} cover={groupCover(group)?.url} />
      <p className="mt-5 font-mono text-[11px] tracking-[0.08em] text-highlight uppercase">Group · Run by {host}</p>
      <h2 className="mt-2 font-serif text-[34px] leading-none tracking-[-0.02em]">{group.name}</h2>
      {group.summary && <p className="mt-3 max-w-[56ch] font-serif text-[18px] leading-[1.45] whitespace-pre-line text-ink-2">{group.summary}</p>}
      <div className="mt-4 flex flex-wrap gap-2">
        {!owner && (
          <Link href={`/groups/${group.id}#join`} className={buttonVariants({})}>
            Join
          </Link>
        )}
        <Link href={`/groups/${group.id}`} className={buttonVariants({ variant: owner ? "default" : "secondary" })}>
          Open the group
        </Link>
      </div>

      {latest.length > 0 ? (
        <>
          <h3 className="mt-9 border-b pb-2.5 font-mono text-[11px] tracking-[0.08em] text-muted-foreground uppercase">Latest</h3>
          <ol className="divide-y">
            {latest.map((t) => {
              const replies = t.replies > 0 ? listReplies(group.id, t.object_uri) : [];
              return (
                <li key={t.id} className="py-5">
                  <p className="font-mono text-[10.5px] tracking-[0.08em] text-highlight uppercase">
                    From {t.local_id ? host : (t.actor_name || t.actor_handle || "a member").split(/\s+/)[0]}
                  </p>
                  <Link href={`/groups/${group.id}#${t.id}`} className="mt-1.5 block">
                    {t.title && <span className="block font-serif text-[21px] leading-[1.2] tracking-[-0.01em]">{t.title}</span>}
                    {t.content && <span className="line-clamp-4 max-w-[60ch] font-serif text-[18px] leading-[1.45] break-words">{t.content}</span>}
                    {!t.title && !t.content && <span className="font-serif text-[18px] italic">A picture</span>}
                  </Link>
                  <p className="mt-1.5 text-[13.5px] text-muted-foreground">
                    {[relative(t.published_at, now), replies.length > 0 ? repliedBy(replies) : null].filter(Boolean).join(" · ")}
                  </p>
                </li>
              );
            })}
          </ol>
        </>
      ) : owner ? (
        <div className="mt-7 border-t py-7">
          <p className="max-w-[46ch] text-[15px] text-ink-2">Say hello first. A welcome tells people what the group is for, and it stays at the top if you pin it.</p>
          <Link href={`/groups/${group.id}?write=1`} className={buttonVariants({ variant: "secondary", className: "mt-4" })}>
            Write a welcome
          </Link>
        </div>
      ) : null}
    </section>
  );
}
