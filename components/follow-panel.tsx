import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { followAction, unfollowAction } from "@/app/actions";
import { listFollowing } from "@/lib/social";

/** Follow box + the people list. Lives at the top of the "others" pane. */
export async function FollowPanel() {
  const people = listFollowing();

  return (
    <section className="flex flex-col gap-3">
      <form action={followAction} className="flex gap-2">
        <Input name="handle" placeholder="Follow @someone@server.social" aria-label="Handle to follow" />
        <Button type="submit" variant="outline">
          Follow
        </Button>
      </form>
      {people.length > 0 && (
        <ul className="flex flex-col">
          {people.map((p) => (
            <li key={p.actor_uri} className="flex items-center justify-between gap-2 border-b border-dashed py-1.5 text-sm">
              <span className="flex min-w-0 items-center gap-2">
                <span className="truncate font-medium">{p.name ?? p.handle}</span>
                <span className="truncate text-xs text-muted-foreground select-all">{p.handle}</span>
                <Badge
                  variant={p.state === "accepted" ? "secondary" : "outline"}
                  className="shrink-0 text-[10px]"
                >
                  {p.state === "accepted" ? "following" : "pending"}
                </Badge>
              </span>
              <form action={unfollowAction}>
                <input type="hidden" name="actor_uri" value={p.actor_uri} />
                <Button type="submit" variant="ghost" size="sm" className="h-7 shrink-0 text-muted-foreground">
                  unfollow
                </Button>
              </form>
            </li>
          ))}
        </ul>
      )}
      {people.length === 0 && (
        <p className="text-xs text-muted-foreground">
          Nobody yet — paste a fediverse handle above. Their posts arrive here once they accept.
        </p>
      )}
    </section>
  );
}
