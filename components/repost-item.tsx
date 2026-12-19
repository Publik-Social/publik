import Link from "next/link";
import { ActorAvatar } from "@/components/actor-avatar";
import { BoostButton } from "@/components/boost-button";
import { RepostMark } from "@/components/icons";
import { RichText } from "@/components/rich-text";
import { relative } from "@/lib/relative";
import { isShortNote } from "@/lib/short-note";
import { profileHref } from "@/lib/people-href";
import type { Repost } from "@/lib/reposts";

/** "mirah.se" from "@mira@mirah.se" */
const domainOf = (handle: string | null) => (handle ? (handle.split("@").filter(Boolean).pop() ?? null) : null);
const hostOf = (uri: string) => {
  try {
    return new URL(uri).host;
  } catch {
    return null;
  }
};

/**
 * Something she reposted, in her archive (Everything): the caps kicker
 * reads "Repost", then whose post it is and what it says, from the copy
 * that reached this server. Signed in, the repost mark undoes it.
 */
export function RepostItem({ repost, now, admin }: { repost: Repost; now: number; admin: boolean }) {
  const { author } = repost;
  const name = author.name?.replace(/:[\w-]+:/g, "").trim() || author.handle || hostOf(author.uri) || "Someone";
  const who = admin ? profileHref(author.handle, author.uri) : author.uri;
  const image = repost.media.find((m) => m.type === "image");
  const text = repost.text;
  const short = text && !image && isShortNote(text) && text.length <= 120 && !/https?:\/\//.test(text);

  return (
    <article className="flex min-w-0 flex-col py-[22px]">
      <div className="flex items-baseline justify-between gap-2.5 text-[10.5px] font-medium tracking-[0.16em] uppercase">
        <span className="flex items-center gap-1.5 text-highlight">
          <RepostMark className="size-3" strokeWidth={2} />
          Repost
        </span>
        <a href={repost.url ?? repost.object_uri} target="_blank" rel="noopener noreferrer" className="text-muted-foreground tabular-nums hover:text-foreground">
          {relative(repost.at, now)}
        </a>
      </div>
      <div className="mt-3 flex min-w-0 items-center gap-2.5">
        <ActorAvatar src={author.avatar} name={name} handle={author.handle ?? name} size={28} />
        <span className="flex min-w-0 items-baseline gap-2">
          {who ? (
            admin ? (
              <Link href={who} className="truncate text-[13.5px] font-semibold hover:underline">
                {name}
              </Link>
            ) : (
              <a href={who} target="_blank" rel="nofollow noopener noreferrer" className="truncate text-[13.5px] font-semibold hover:underline">
                {name}
              </a>
            )
          ) : (
            <span className="truncate text-[13.5px] font-semibold">{name}</span>
          )}
          {author.handle && <span className="truncate text-[12.5px] text-muted-foreground">{domainOf(author.handle)}</span>}
        </span>
      </div>
      {text ? (
        short ? (
          <p className="mt-2.5 font-serif text-[23px] leading-[1.15] tracking-[-0.018em] text-balance whitespace-pre-line break-words sm:text-[25px]">
            <RichText text={text} mentions={repost.mentions} internal={admin} />
          </p>
        ) : (
          <div className="mt-2.5 line-clamp-6 space-y-2 text-[15px] leading-[1.55] text-pretty break-words">
            {text.split(/\n\s*\n+/).map((p, i) => (
              <p key={i} className="whitespace-pre-line">
                <RichText text={p.trim()} mentions={repost.mentions} internal={admin} />
              </p>
            ))}
          </div>
        )
      ) : (
        !image && (
          <a href={repost.url ?? repost.object_uri} target="_blank" rel="noopener noreferrer" className="mt-2.5 text-[14px] text-muted-foreground hover:text-foreground">
            Open the post ↗
          </a>
        )
      )}
      {image && (
        <a href={repost.url ?? repost.object_uri} target="_blank" rel="noopener noreferrer" className="mt-3 block">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={image.url} alt={image.alt ?? ""} loading="lazy" className="aspect-[4/3.3] w-full rounded-(--r-media) bg-muted object-cover" />
        </a>
      )}
      {admin && (
        <div className="-ml-2 mt-2">
          <BoostButton objectUri={repost.object_uri} initialBoosted boostable />
        </div>
      )}
    </article>
  );
}
