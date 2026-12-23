"use client";

import { useState, useTransition } from "react";
import { Check, Copy } from "lucide-react";
import { joinFromAppAction } from "@/app/groups/actions";

/**
 * Joining a group happens in the visitor's own app: they type their
 * address, their server's follow page opens with the group filled in.
 * Copying the group's address is the other door.
 */
export function JoinBox({ groupId, name, handle, approve, membersOnly = false }: { groupId: string; name: string; handle: string; approve: boolean; membersOnly?: boolean }) {
  const [address, setAddress] = useState("");
  const [error, setError] = useState<"address" | "unreachable" | null>(null);
  const [copied, setCopied] = useState(false);
  const [pending, start] = useTransition();

  const copy = () =>
    navigator.clipboard?.writeText(handle).then(
      () => {
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      },
      () => {},
    );

  return (
    <section aria-label={`Join ${name}`} className="rounded-(--r-panel) bg-warm p-5 sm:p-6">
      <h2 className="font-display text-[26px] leading-tight italic">Pull up a chair.</h2>
      <p className="mt-1 text-[14.5px] leading-[1.5] text-ink-2">
        {membersOnly ? (
          <>Ask to join {name} free, from the app you already use: Publik, Mastodon and most others work. The host lets each new member in, and only members can read it.</>
        ) : (
          <>
            Join {name} free, from the app you already use: Publik, Mastodon and most others work. You can read along without joining.
            {approve ? " The host lets each new member in." : ""}
          </>
        )}
      </p>
      <form
        className="mt-4 flex gap-2 max-sm:flex-col"
        onSubmit={(e) => {
          e.preventDefault();
          setError(null);
          if (!address.trim()) {
            setError("address");
            return;
          }
          start(async () => {
            const res = await joinFromAppAction(groupId, address);
            if ("url" in res) window.location.assign(res.url);
            else setError(res.error);
          });
        }}
      >
        <label className="sr-only" htmlFor="join-address">
          Your address
        </label>
        <input
          id="join-address"
          value={address}
          onChange={(e) => setAddress(e.target.value)}
          placeholder="you@mastodon.social"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          className="h-[42px] min-w-0 shrink-0 rounded-lg sm:flex-1 border bg-card px-3 text-[15px] outline-none focus:border-ring/60"
        />
        <button
          type="submit"
          disabled={pending}
          className="h-[42px] rounded-lg bg-primary px-4 text-[15px] font-medium text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-60"
        >
          {pending ? "Opening…" : "Join"}
        </button>
      </form>
      {error && (
        <p className="mt-2 text-[13px] text-destructive">
          {error === "address" ? "That doesn't look like an address. It looks like you@yourserver.social." : "Couldn't reach your server. Try copying the group's address instead."}
        </p>
      )}
      <p className="mt-4 text-[13.5px] leading-[1.7] text-ink-2">
        Or copy{" "}
        <button type="button" onClick={copy} className="inline-flex items-center gap-1.5 rounded-lg bg-card px-2 py-0.5 align-middle font-mono text-[13px] text-foreground">
          {handle}
          {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
        </button>
        , search for it in your app and follow it. {membersOnly ? "To post, mention the address in a post for mentioned people only." : "To post, include the address in a public post."} To leave, unfollow it there.
      </p>
    </section>
  );
}
