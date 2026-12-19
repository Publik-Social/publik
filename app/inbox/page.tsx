import Link from "next/link";
import { AppHeader } from "@/components/app-header";
import { markInboxReadAction } from "@/app/actions";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { requestClock, relative } from "@/lib/relative";
import { config } from "@/lib/config";
import { isAuthed } from "@/lib/auth";
import { redirect } from "next/navigation";
import { listInboxItems, type InboxItem } from "@/lib/social";
import { getPostByUrl } from "@/lib/posts";

export default async function InboxPage() {
  if (!(await isAuthed())) redirect("/login");
  const now = requestClock();
  const items = listInboxItems();
  const groups = {
    Direct: items.filter((i) => i.direct === 1),
    Replies: items.filter((i) => i.direct === 0 && i.in_reply_to != null),
    Mentions: items.filter((i) => i.direct === 0 && i.is_mention > 0),
    Boosts: items.filter((i) => i.activity_type === "Announce" && i.object_uri != null && getPostByUrl(i.object_uri) != null),
  };
  const unread = items.filter((i) => i.read_at == null).length;

  return (
    <main className="lg:flex lg:h-screen lg:flex-col lg:overflow-hidden">
      <AppHeader handle={config.displayHandle} unread={unread} />
      <div className="lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
        <div className="mx-auto flex w-full max-w-xl flex-col gap-6 px-5 py-6">
          <div className="flex items-center justify-between">
            <p className="text-sm text-muted-foreground">Direct messages, replies and mentions — things addressed to you.</p>
            {unread > 0 && (
              <form action={markInboxReadAction}>
                <Button type="submit" variant="outline" size="sm" className="h-8 px-3">
                  Mark all read
                </Button>
              </form>
            )}
          </div>

          {items.length === 0 ? (
            <p className="py-16 text-center text-sm text-muted-foreground">
              Nothing here. Replies, mentions and boosts arrive on their own.
            </p>
          ) : (
            (Object.keys(groups) as (keyof typeof groups)[]).map((name) =>
              groups[name].length > 0 ? (
                <section key={name} className="flex flex-col gap-3">
                  <h2 className="flex items-center gap-2 text-xs font-medium tracking-wide text-muted-foreground uppercase">
                    {name}
                    <Badge variant="outline" className="font-normal">{groups[name].length}</Badge>
                  </h2>
                  {groups[name].map((item) => (
                    <InboxCard key={item.id} item={item} now={now} />
                  ))}
                </section>
              ) : null,
            )
          )}
        </div>
      </div>
    </main>
  );
}

function InboxCard({ item, now }: { item: InboxItem; now: number }) {
  return (
    <Card className={`py-4 ${item.read_at == null ? "border-foreground/30" : "opacity-80"}`}>
      <CardContent className="flex flex-col gap-1.5 px-6">
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <span className="font-medium text-foreground">{item.actor_name ?? item.actor_handle}</span>
          {item.actor_handle && <span className="select-all">{item.actor_handle}</span>}
          <span>·</span>
          <span>{item.occurred_at ? relative(item.occurred_at, now) : ""}</span>
        </div>
        {item.summary && <p className="text-sm font-medium">{item.summary}</p>}
        {item.content && (
          <p className="line-clamp-3 text-sm leading-relaxed text-foreground/90">{item.content}</p>
        )}
        {item.object_uri && (
          <a href={item.object_uri} className="text-xs text-muted-foreground underline-offset-2 hover:underline">
            open original ↗
          </a>
        )}
      </CardContent>
    </Card>
  );
}
