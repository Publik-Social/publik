import { Bot, Lock } from "lucide-react";
import { VerifiedLink } from "@/components/verified-badge";
import { fieldLink, withoutTicks } from "@/lib/profile-links";

/**
 * Under someone's bio: their profile links and facts (Mastodon's fields),
 * then a quiet line with when they joined, whether they approve followers,
 * and whether it's a bot. Remote text, already stripped to plain text.
 */
export function PersonFacts({
  fields,
  verified,
  joined,
  locked,
  bot,
}: {
  fields: { name: string; value: string }[];
  /** the addresses that link back to them (lib/verified-links) */
  verified: string[];
  joined: string | null;
  locked: boolean;
  bot: boolean;
}) {
  const notes = [
    locked && (
      <span key="locked" className="flex items-center gap-1">
        <Lock className="size-3.5" strokeWidth={1.6} /> Approves followers
      </span>
    ),
    bot && (
      <span key="bot" className="flex items-center gap-1">
        <Bot className="size-3.5" strokeWidth={1.6} /> Bot
      </span>
    ),
    joined && (
      <span key="joined">
        Joined {new Date(joined).toLocaleDateString("en-GB", { month: "short", year: "numeric", timeZone: "UTC" })}
      </span>
    ),
  ].filter(Boolean);
  if (fields.length === 0 && notes.length === 0) return null;
  return (
    <div className="max-w-[560px]">
      {fields.length > 0 && (
        <dl className="divide-y border-y">
          {fields.map((f, i) => {
            const link = fieldLink(f.value);
            return (
              <div key={i} className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-3 py-2 text-[13.5px]">
                <dt className="truncate font-medium text-muted-foreground">{withoutTicks(f.name)}</dt>
                <dd className="break-words">
                  {link ? (
                    <>
                      <a href={link.href} rel="me nofollow noopener noreferrer" target="_blank" className="font-medium text-highlight underline-offset-2 hover:underline">
                        {link.label}
                      </a>
                      {verified.includes(link.href) && <VerifiedLink address={link.label} />}
                    </>
                  ) : (
                    withoutTicks(f.value)
                  )}
                </dd>
              </div>
            );
          })}
        </dl>
      )}
      {notes.length > 0 && <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-muted-foreground">{notes}</p>}
    </div>
  );
}
