import { after } from "next/server";
import { Stream } from "@/components/stream";
import { fetchActorCards, withAvatars } from "@/lib/actor-cards";
import { ownPostIds } from "@/lib/activity";
import { boostedUris } from "@/lib/boosts";
import { groupOfPost, myGroups } from "@/lib/joined-groups";
import { feedSources } from "@/lib/feed-search";
import { likedUris } from "@/lib/likes";
import { fetchLinkCards, withLinkCards } from "@/lib/link-cards";
import { checkQuotes } from "@/lib/quote-exchange";
import { withQuotes } from "@/lib/quotes";
import { listFollowing, type FollowingItem } from "@/lib/social";

/** Posts out of her feed, each on its own and as they look there: what a hashtag's page and search found. Only for her. */
export function FeedPosts({ items, now, label }: { items: FollowingItem[]; now: number; label: string }) {
  const { rows: pictured, missing: noAvatar } = withAvatars(items.map((item) => ({ item, depth: 0 as const, unknownParent: false, replyingToMine: false, rootId: item.id })));
  if (noAvatar.length > 0) after(() => fetchActorCards(noAvatar).then(() => undefined));
  const { rows: quoted, missing: toCheck } = withQuotes(pictured);
  if (toCheck.length > 0) after(() => checkQuotes(toCheck));
  const { rows, missing: noCard } = withLinkCards(quoted);
  if (noCard.length > 0) after(() => fetchLinkCards(noCard));
  return (
    <Stream
      groups={myGroups()}
      now={now}
      ownPosts={ownPostIds(rows.map((r) => r.item))}
      rows={rows.map((r) => ({ ...r, item: { ...r.item, replyGroup: r.item.object_uri ? groupOfPost(r.item.object_uri) : null } }))}
      admin
      liked={likedUris()}
      boosted={boostedUris()}
      followed={[...feedSources()]}
      requested={listFollowing().filter((p) => p.state !== "accepted").map((p) => p.actor_uri)}
      peopleActions
      showFilters={false}
      label={label}
    />
  );
}
