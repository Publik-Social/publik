import { AppHeader } from "@/components/app-header";
import { markInboxReadAction } from "@/app/actions";
import { Button } from "@/components/ui/button";
import { ActorAvatar } from "@/components/actor-avatar";
import { Card, CardContent } from "@/components/ui/card";
import { requestClock, relative } from "@/lib/relative";
import { config } from "@/lib/config";
import { isAuthed } from "@/lib/auth";
import { redirect } from "next/navigation";
import { listInboxItems, type InboxItem } from "@/lib/social";

export default async function InboxPage() {
  if (!(await isAuthed())) redirect("/login");
  const now = requestClock();
  // The inbox is for what is addressed to you — direct messages (2026-12-19).
  const all = listInboxItems();
  const items = all.filter((i) => i.direct === 1);
  const unread = items.filter((i) => i.read_at == null).length;

  return (
    <main className="lg:flex lg:h-screen lg:flex-col lg:overflow-hidden">
      <AppHeader handle={config.displayHandle} unread={unread} />
      <div className="lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
        <div className="mx-auto flex w-full max-w-xl flex-col gap-6 px-5 py-6">
          <div className="flex items-center justify-between">
            <p className="text-sm text-muted-foreground">Direct messages — private by definition, gone never.</p>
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
              No direct messages yet.
            </p>
          ) : (
            <section className="flex flex-col gap-3" aria-label="Direct messages">
              {items.map((item) => (
                <InboxCard key={item.id} item={item} now={now} />
              ))}
            </section>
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
        <div className="flex flex-wrap items-baseline gap-2 text-xs text-muted-foreground">
          <ActorAvatar src={item.actor_avatar} name={item.actor_name} handle={item.actor_handle} size={28} />
          <span className="font-semibold text-foreground">{item.actor_name ?? item.actor_handle}</span>
          {item.actor_handle && <span className="select-all">{item.actor_handle}</span>}
          <span>·</span>
          <span>{item.occurred_at ? relative(item.occurred_at, now) : ""}</span>
        </div>
        {item.summary && <p className="text-sm font-medium">{item.summary}</p>}
        {item.content && (
          <p className="whitespace-pre-line text-sm leading-relaxed text-foreground/90">{item.content}</p>
        )}
        {item.object_uri && (
          <a href={item.object_uri} className="w-fit text-xs text-muted-foreground underline-offset-2 hover:underline">
            open original ↗
          </a>
        )}
      </CardContent>
    </Card>
  );
}
