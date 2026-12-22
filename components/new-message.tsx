"use client";

import Link from "next/link";
import { useState } from "react";
import { ActorAvatar } from "@/components/actor-avatar";
import { cleanName } from "@/components/person-row";
import { buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export type MessagePerson = { uri: string; name: string | null; handle: string | null; avatar: string | null };

const SHOWN = 8;
const hrefTo = (uri: string) => `/inbox?to=${encodeURIComponent(uri)}`;

/**
 * Who a new message is to: people she follows and her readers come up as
 * she types; anyone else by their whole address. A plain form and links, so
 * choosing works before the page's script does.
 */
export function NewMessage({ people, defaultValue = "" }: { people: MessagePerson[]; defaultValue?: string }) {
  const [text, setText] = useState(defaultValue);
  const q = text.trim().toLowerCase().replace(/^@/, "");
  const found = people.filter((p) => !q || p.name?.toLowerCase().includes(q) || p.handle?.toLowerCase().includes(q)).slice(0, SHOWN);

  return (
    <div className="flex flex-col gap-3">
      <form action="/inbox" className="flex items-center gap-2">
        <Input
          name="to"
          required
          autoFocus
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="A name, or @name@server"
          aria-label="Who to write to"
          autoComplete="off"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
        />
        <button type="submit" className={buttonVariants({ size: "lg" })}>
          Next
        </button>
      </form>
      {found.length > 0 && (
        <ul className="-mx-2 flex flex-col">
          {found.map((p) => (
            <li key={p.uri}>
              <Link href={hrefTo(p.uri)} prefetch={false} className="flex items-center gap-3 rounded-2xl px-2 py-2 transition-colors hover:bg-muted/60">
                <ActorAvatar src={p.avatar} name={p.name} handle={p.handle} size={36} />
                <span className="min-w-0 leading-5">
                  <span className="block truncate text-[14.5px] font-medium">{cleanName(p.name) ?? p.handle}</span>
                  {p.handle && <span className="block truncate text-[13px] text-muted-foreground">{p.handle}</span>}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {q && found.length === 0 && (
        <p className="text-[13.5px] text-muted-foreground">
          Nobody you follow, and none of your readers, by that name. For anyone else, type their whole address, like @name@mastodon.social.
        </p>
      )}
    </div>
  );
}
