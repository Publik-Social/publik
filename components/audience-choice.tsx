"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import type { Audience } from "@/lib/audience";
import type { Reactions } from "@/lib/reactions";

/** an essay can also be for supporters; that is chosen in the editor, where its line is */
type Who = Audience | "supporters";
export type Seen = { who: Who; reactions: Reactions };

const NAMES: Record<Who, string> = { public: "Everyone", supporters: "Supporters, and the opening for everyone", private: "Only your followers", me: "Only you" };
const WIDE: Record<Who, number> = { public: 3, supporters: 2, private: 1, me: 0 };

const some = (n: number, one: string, more: string) => (n > 0 ? [`${n.toLocaleString("en-GB")} ${n === 1 ? one : more}`] : []);

/** "3 likes, 1 repost and 2 replies" */
function list(posts: Seen[]): string {
  const sum = (key: keyof Reactions) => posts.reduce((n, p) => n + p.reactions[key], 0);
  const parts = [...some(sum("likes"), "like", "likes"), ...some(sum("boosts"), "repost", "reposts"), ...some(sum("replies"), "reply", "replies")];
  return parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}` : (parts[0] ?? "");
}

/** What the change does, said before it is made. */
function Effect({ posts, to }: { posts: Seen[]; to: Who }) {
  const fewer = posts.filter((p) => WIDE[to] < WIDE[p.who]);
  const more = posts.length - fewer.length - posts.filter((p) => p.who === to).length;
  const one = posts.length === 1;
  const lost = list(fewer);
  if (fewer.length === 0) {
    if (more === 0) return null;
    if (posts.some((p) => p.who === "supporters")) return <p>Anyone can read all of it, here and in other apps. Likes and replies stay.</p>;
    return <p>{one ? "It appears" : "They appear"} on your page for anyone to see. Nothing is sent to your followers again, and likes and replies stay.</p>;
  }
  return (
    <>
      <p className="font-medium text-foreground">
        {lost ? `${one ? "This post loses its" : "These posts lose their"} ${lost}, for good.` : `Any likes, reposts and replies ${one ? "it has" : "they have"} are lost for good.`}
      </p>
      <p>
        {to === "me"
          ? `${one ? "It moves" : "They move"} to Archive under Manage. `
          : `${one ? "It leaves" : "They leave"} your public page. If ${one ? "it was" : "they were"} sent to your followers, they get a new copy. `}
        Old links stop working. Other servers are asked to delete their copies, but we can&rsquo;t make them.
      </p>
    </>
  );
}

/** Who can see one post or several. Asked in place, with what it changes. */
export function AudienceChoice({
  title,
  posts,
  options,
  start,
  yes,
  busy,
  pending,
  onYes,
  onNo,
}: {
  title: string;
  posts: Seen[];
  options: Who[];
  start: Who;
  yes: string;
  busy: string;
  pending: boolean;
  onYes: (who: Audience) => void;
  onNo: () => void;
}) {
  const [who, setWho] = useState<Who>(start);
  const same = posts.every((p) => p.who === who);
  return (
    <fieldset disabled={pending}>
      <legend className="contents">
        <span className="block text-sm font-medium">{title}</span>
      </legend>
      <div className="mt-2 grid gap-1 text-sm">
        {options.map((value) => (
          <label key={value} className="flex min-h-8 cursor-pointer items-center gap-2.5">
            <input type="radio" name="who" checked={who === value} onChange={() => setWho(value)} className="size-4 accent-[var(--action)]" />
            {NAMES[value]}
          </label>
        ))}
      </div>
      {/* coming out of the archive there is nothing to lose, and the page says the rest */}
      {!same && !posts.every((p) => p.who === "me") && (
        <div role="status" className="mt-3 max-w-[520px] space-y-1.5 text-[13px] leading-relaxed text-muted-foreground">
          <Effect posts={posts} to={who} />
        </div>
      )}
      <div className="mt-4 flex flex-wrap gap-2">
        <Button type="button" size="sm" disabled={pending || same} onClick={() => who !== "supporters" && onYes(who)}>
          {pending ? busy : yes}
        </Button>
        <Button type="button" size="sm" variant="secondary" disabled={pending} onClick={onNo}>
          Cancel
        </Button>
      </div>
    </fieldset>
  );
}
