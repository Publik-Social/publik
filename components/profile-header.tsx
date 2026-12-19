import type { ReactNode } from "react";
import { Bot, ExternalLink, Lock } from "lucide-react";
import { ActorAvatar } from "@/components/actor-avatar";
import { fieldLink } from "@/lib/profile-links";

function compact(n: number): string {
  return n >= 10_000 ? `${Math.round(n / 1000)}k` : n >= 1000 ? `${(n / 1000).toFixed(1).replace(/\.0$/, "")}k` : String(n);
}

export type ProfileHeaderProps = {
  name: string;
  handle: string;
  bio: string;
  avatar: string | null;
  header: string | null;
  fields: { name: string; value: string }[];
  posts?: number | null;
  following?: number | null;
  followers?: number | null;
  joined?: string | null;
  locked?: boolean;
  bot?: boolean;
  /** "Open on their server" for remote people */
  external?: string | null;
  /** Follow / Edit profile, top right */
  action?: ReactNode;
  /** remote images: don't leak her page URL to their server */
  remote?: boolean;
};

/**
 * One profile layout for everyone: her public page, her own full profile
 * and other people's profiles look the same (header image, avatar, name,
 * bio, links, counts).
 */
export function ProfileHeader(p: ProfileHeaderProps) {
  const stats = [
    p.posts != null && { n: p.posts, label: p.posts === 1 ? "post" : "posts" },
    p.following != null && { n: p.following, label: "following" },
    p.followers != null && { n: p.followers, label: p.followers === 1 ? "follower" : "followers" },
  ].filter(Boolean) as { n: number; label: string }[];

  return (
    <section className="surface overflow-hidden" aria-label="Profile">
      <div className="h-32 w-full bg-gradient-to-br from-primary/30 via-primary/10 to-accent sm:h-40">
        {p.header && (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img src={p.header} alt="" className="h-full w-full object-cover" {...(p.remote ? { referrerPolicy: "no-referrer" } : {})} />
        )}
      </div>
      <div className="px-4 pb-4">
        <div className="-mt-10 flex items-end justify-between gap-3">
          <span className="bg-background p-1" style={{ borderRadius: "var(--av-ring-r)" }}>
            <ActorAvatar src={p.avatar} name={p.name} handle={p.handle} size={84} />
          </span>
          {p.action}
        </div>
        <div className="mt-2">
          <h1 className="flex items-center gap-1.5 text-[20px] font-bold leading-tight tracking-tight">
            <span className="truncate">{p.name}</span>
            {p.locked && <Lock className="size-4 shrink-0 text-muted-foreground" aria-label="Approves followers" />}
            {p.bot && (
              <span className="flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                <Bot className="size-3" /> Bot
              </span>
            )}
          </h1>
          <p className="truncate text-[14px] text-muted-foreground select-all">{p.handle}</p>
        </div>
        {p.bio && <p className="mt-3 whitespace-pre-line break-words text-[15px] leading-[1.5]">{p.bio}</p>}
        {p.fields.length > 0 && (
          <dl className="mt-3 divide-y overflow-hidden rounded-xl ring-1 ring-border">
            {p.fields.map((f, i) => {
              const link = fieldLink(f.value);
              return (
                <div key={i} className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-3 px-3 py-2 text-[13px]">
                  <dt className="truncate font-medium text-muted-foreground">{f.name}</dt>
                  <dd className="break-words">
                    {link ? (
                      <a
                        href={link.href}
                        rel="me nofollow noopener noreferrer"
                        target="_blank"
                        className="font-medium text-primary underline-offset-2 hover:underline dark:text-accent-foreground"
                      >
                        {link.label}
                      </a>
                    ) : (
                      f.value
                    )}
                  </dd>
                </div>
              );
            })}
          </dl>
        )}
        {(stats.length > 0 || p.joined || p.external) && (
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-muted-foreground">
            {stats.map((s) => (
              <span key={s.label}>
                <span className="font-semibold text-foreground">{compact(s.n)}</span> {s.label}
              </span>
            ))}
            {p.joined && (
              <span>
                Joined {new Date(p.joined).toLocaleDateString("en-GB", { month: "short", year: "numeric", timeZone: "UTC" })}
              </span>
            )}
            {p.external && (
              <a href={p.external} target="_blank" rel="noopener noreferrer" className="ml-auto flex items-center gap-1 hover:text-foreground">
                Open on their server <ExternalLink className="size-3.5" />
              </a>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
