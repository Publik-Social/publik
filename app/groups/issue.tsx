import Link from "next/link";
import { coverLine, issueLabel, pickByline, type Issue } from "@/lib/group-issues";
import { groupWords } from "@/lib/group-words";
import type { Group } from "@/lib/groups";

/**
 * The weekly issue, set like a page from a small magazine: a mono kicker
 * with the number and week, a serif cover line, numbered conversations and
 * one quote. `card` is the version that sits among the group's threads.
 */
export function IssueView({ group, issue, card = false }: { group: Group; issue: Issue; card?: boolean }) {
  const href = (id: string) => `/groups/${group.id}#${id}`;
  const words = groupWords(issue.language);
  return (
    <div lang={issue.language} className={card ? "rounded-(--r-media) border bg-card px-5 py-5 sm:px-6" : ""}>
      <p className="font-mono text-[11px] tracking-[0.08em] text-highlight uppercase">
        {card ? `${group.name} · ` : ""}{issueLabel(issue)}
      </p>
      <p className={`mt-2 font-display leading-[1.2] ${card ? "text-[22px]" : "text-[28px] sm:text-[32px]"}`}>{coverLine(group, issue)}</p>
      <ol className={`flex flex-col ${card ? "mt-4 gap-3" : "mt-7 gap-6"}`}>
        {issue.picks.map((p, i) => (
          <li key={p.id} className="flex gap-3.5">
            <span className={`font-display text-muted-foreground italic ${card ? "text-[18px]" : "text-[26px]"} leading-none`}>{i + 1}</span>
            <div className="min-w-0">
              <Link href={href(p.id)} className={`font-display leading-snug hover:underline ${card ? "text-[17px]" : "text-[21px]"}`}>
                {p.title || p.lead || words.aConversation}
              </Link>
              {!card && p.title && p.lead && <p className="mt-1 font-serif text-[17px] leading-[1.5] text-ink-2">{p.lead}</p>}
              <p className="mt-0.5 text-[13px] text-muted-foreground">{pickByline(p, issue.language)}</p>
            </div>
          </li>
        ))}
      </ol>
      {issue.quote && (
        <blockquote className={`border-l-2 border-foreground pl-4 ${card ? "mt-4" : "mt-8"}`}>
          <p className={`font-display italic leading-[1.4] ${card ? "text-[16px]" : "text-[20px]"}`}>{words.quotes[0]}{issue.quote.text}{words.quotes[1]}</p>
          <p className="mt-1 text-[13px] text-muted-foreground">{issue.quote.by}</p>
        </blockquote>
      )}
      {card && group.visibility !== "members" && (
        <Link href={`/groups/${group.id}/issues/${issue.number}`} className="mt-4 inline-block text-[13.5px] font-medium hover:underline">
          {words.readIssue} →
        </Link>
      )}
    </div>
  );
}
