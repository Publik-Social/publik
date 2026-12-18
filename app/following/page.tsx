import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Masthead } from "@/components/site-nav";
import { followAction, unfollowAction } from "@/app/actions";
import { unreadCount } from "@/lib/social";
import { KINDS } from "@/lib/posts";
import { requestClock, relative } from "@/lib/relative";
import { listFollowing, listInboxItems, type InboxItem } from "@/lib/social";

export default async function FollowingPage({
  searchParams,
}: {
  searchParams: Promise<{ kind?: string; error?: string }>;
}) {
  const { kind, error } = await searchParams;
  const now = requestClock();
  const people = listFollowing();
  const all = listInboxItems();
  const stream = all.filter(
    (item) =>
      item.activity_type === "Create" &&
      (kind == null || kind === "all" || item.kind === kind),
  );
  const unread = unreadCount();

  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col gap-6 px-5 pt-14 pb-24">
      <Masthead active="/following" unread={unread} />

      {error && (
        <p className="rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-3 text-sm">
          {error === "invalid" && "That doesn't look like a fediverse handle — try @name@server.social."}
          {error === "lookup" && "Couldn't find that account on its server. Check the spelling (@name@host)."}
          {error === "send" && "Found the account, but our follow failed to send — see the server log."}
          {error === "unknown" && "Something went wrong reaching that server. Try again in a moment."}
        </p>
      )}

      <Card>
        <CardContent className="px-6">
          <form action={followAction} className="flex gap-2">
            <Input name="handle" placeholder="Follow @someone@server.social" aria-label="Handle to follow" />
            <Button type="submit" variant="outline">Follow</Button>
          </form>
          {people.length > 0 && (
            <ul className="mt-4 flex flex-col gap-2">
              {people.map((p) => (
                <li key={p.actor_uri} className="flex items-center justify-between gap-2 text-sm">
                  <span className="flex items-center gap-2">
                    <span className="font-medium">{p.name ?? p.handle}</span>
                    <span className="text-xs text-muted-foreground select-all">{p.handle}</span>
                    <Badge variant={p.state === "accepted" ? "secondary" : "outline"} className="text-[10px]">
                      {p.state === "accepted" ? "following" : "pending"}
                    </Badge>
                  </span>
                  <form action={unfollowAction}>
                    <input type="hidden" name="actor_uri" value={p.actor_uri} />
                    <Button type="submit" variant="ghost" size="sm" className="h-7 text-muted-foreground">
                      Unfollow
                    </Button>
                  </form>
                </li>
              ))}
            </ul>
          )}
          {people.length === 0 && (
            <p className="mt-3 text-xs text-muted-foreground">
              Nobody yet — paste a fediverse handle above. Their posts arrive here once they accept.
            </p>
          )}
        </CardContent>
        <CardFooter className="hidden" />
      </Card>

      <nav className="flex flex-wrap items-center gap-1.5" aria-label="Format filters">
        {[{ kind: "all", label: "All" }, ...KINDS].map(({ kind: k, label }) => (
          <Button
            key={k}
            asChild
            variant={(kind ?? "all") === k ? "default" : "ghost"}
            size="sm"
            className="h-8 rounded-full px-3"
          >
            <a href={k === "all" ? "/following" : `/following?kind=${k}`}>{label}</a>
          </Button>
        ))}
      </nav>

      <section className="flex flex-col gap-5">
        {stream.length === 0 ? (
          <p className="py-16 text-center text-sm text-muted-foreground">
            Nothing from the people you follow yet.
          </p>
        ) : (
          stream.map((item) => <StreamCard key={item.id} item={item} now={now} />)
        )}
      </section>
    </main>
  );
}

function StreamCard({ item, now }: { item: InboxItem; now: number }) {
  const media: { url: string; alt: string }[] = (() => {
    try {
      return item.media_json ? JSON.parse(item.media_json) : [];
    } catch {
      return [];
    }
  })();
  return (
    <Card className={`py-6 ${item.read_at == null ? "border-foreground/25" : "opacity-90"}`}>
      <CardContent className="flex flex-col gap-2 px-6">
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <span className="font-medium text-foreground">{item.actor_name ?? item.actor_handle}</span>
          {item.actor_handle && <span className="select-all">{item.actor_handle}</span>}
          <span>·</span>
          <span>{item.occurred_at ? relative(item.occurred_at, now) : ""}</span>
          {item.kind && (
            <Badge variant="outline" className="font-normal text-muted-foreground">
              {KINDS.find((k) => k.kind === item.kind)?.label ?? item.kind}
            </Badge>
          )}
        </div>
        {item.summary && <h2 className="font-serif text-lg font-semibold leading-snug">{item.summary}</h2>}
        {item.content && (
          <p className="whitespace-pre-line font-serif text-[15px] leading-relaxed text-foreground/90">{item.content}</p>
        )}
        {media.length > 0 && (
          <div className={`grid gap-2 ${media.length > 1 ? "grid-cols-2" : "grid-cols-1"}`}>
            {media.slice(0, 4).map((m, i) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={i} src={m.url} alt={m.alt ?? ""} className="aspect-[8/5] w-full rounded-lg border object-cover" />
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
