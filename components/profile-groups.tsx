import Link from "next/link";
import { GroupCover, repliedBy } from "@/app/groups/ui";
import { OwnerLine } from "@/components/owner-line";
import { buttonVariants } from "@/components/ui/button";
import { config } from "@/lib/config";
import { groupCover, isMembersOnly, listGroups, listReplies, listThreads, type Group } from "@/lib/groups";
import { getProfile } from "@/lib/profile";
import { relative } from "@/lib/relative";

const LATEST = 3;

/** The Groups tab on her page: what the group is, how to join, and what she last wrote there. */
export function ProfileGroups({ owner = false, now }: { owner?: boolean; now: number }) {
  const host = (getProfile().name || config.displayHandle).split(/\s+/)[0];
  return (
    <div className="flex flex-col gap-14 pt-3">
      {listGroups().map((group) => (
        <GroupSection key={group.id} group={group} host={host} owner={owner} now={now} />
      ))}
    </div>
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
