import { ownPostIds } from "@/lib/activity";
import { GroupHome } from "./group-home";
import { ownGroupAt } from "@/lib/groups";
import { joinedGroups } from "@/lib/joined-groups";
import { conversationsFromCopies } from "@/lib/group-conversations";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AppHeader } from "@/components/app-header";
import { PageHead, frame, measure } from "@/components/page-frame";
import { RemotePeopleSheet } from "@/components/remote-people-sheet";
import { PersonFacts } from "@/components/person-facts";
import { StoryAvatar } from "@/components/story-avatar";
import { ExternalLink, Mail } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { NO_DIRECT_TEXT, noDirectReason } from "@/lib/direct-reach";
import { hiddenActors } from "@/lib/muted";
import { ProfileFollowButton } from "@/components/profile-follow-button";
import { Stream } from "@/components/stream";
import { sectionTabs } from "@/lib/page-sections";
import { FilterTabs } from "@/components/filter-tabs";
import { PersonGroups, PersonPodcast } from "@/components/person-sections";
import { isAuthed } from "@/lib/auth";
import { config } from "@/lib/config";
import { getProfile } from "@/lib/profile";
import { db } from "@/db/client";
import { getRemoteProfile, mostlyPhotos } from "@/lib/remote-profile";
import { tabOf } from "@/lib/media-shape";
import { showSensitive } from "@/lib/sensitive";
import { likedUris } from "@/lib/likes";
import { boostedUris } from "@/lib/boosts";
import { listFollowingRows, unreadCount, type FollowingItem } from "@/lib/social";
import { unreadActivityCounts } from "@/lib/activity";
import { requestClock } from "@/lib/relative";
import { after } from "next/server";
import { fetchActorCards, withAvatars } from "@/lib/actor-cards";
import { fetchLinkCards, withLinkCards } from "@/lib/link-cards";
import { withQuotes } from "@/lib/quotes";
import { checkQuotes } from "@/lib/quote-exchange";
import { checkLinks, verifiedLinks } from "@/lib/verified-links";
import { pruneGonePosts } from "@/lib/prune-gone";


/**
 * Someone's fediverse profile, in Publik's layout. Signed-in only: fetching
 * uses her signing key, and the public shouldn't be able to make her
 * server fetch arbitrary URLs.
 */
export default async function PersonPage({
  params,
  searchParams,
}: {
  params: Promise<{ target: string }>;
  searchParams: Promise<{ stream?: string }>;
}) {
  const { target } = await params;
  // a remote follow lands here signed out: come back after signing in
  if (!(await isAuthed())) redirect(`/login?next=${encodeURIComponent(`/people/${target}`)}`);
  const own = ownGroupAt(target);
  if (own) redirect(`/groups/${own}`);
  const { stream } = await searchParams;
  const now = requestClock();
  const result = await getRemoteProfile(target);

  const folioDetail = (() => {
    try {
      return decodeURIComponent(target).replace(/^@/, "");
    } catch {
      return target;
    }
  })();
  const header = (
    <AppHeader handle={config.displayHandle} me={getProfile()} unread={unreadCount()} activity={unreadActivityCounts().total} authed back="/" folio={{ section: "People", detail: folioDetail }} />
  );

  if (!result.ok) {
    const decoded = (() => {
      try {
        return decodeURIComponent(target);
      } catch {
        return target;
      }
    })();
    return (
      <main className="min-h-screen pb-24">
        {header}
        <div className={`${frame} pt-6 sm:pt-9`}>
          <div className={`${measure} surface px-6 py-14 text-center`}>
            <p className="text-sm font-medium">
              {result.error === "unreachable" ? "Their server didn't answer" : "Profile not found"}
            </p>
            <p className="mt-1 break-all text-sm text-muted-foreground">
              {result.error === "unreachable"
                ? "It may be down or slow right now. Try again in a moment."
                : `Couldn't find anyone at ${decoded}.`}
            </p>
          </div>
        </div>
      </main>
    );
  }

  const p = result.profile;
  const follow = db.prepare("SELECT state FROM following WHERE actor_uri = ?").get(p.actorUri) as { state: string } | undefined;
  const encoded = encodeURIComponent(p.handle);
  // their outbox only shows public posts (a Publik outbox shows none), so
  // add what reached her inbox: followers-only posts too once she follows
  const merged = mergeRows(listFollowingRows(p.actorUri).filter((r) => r.activity_type === "Announce" || !r.in_reply_to), p.rows);
  // their boosts show the writer's name and picture, not theirs: what's known now, the rest looked up after the page
  const showing = showSensitive();
  // what they pinned comes first, and not again by date
  const pinned = p.pinned ?? [];
  const pinnedUris = new Set(pinned.map((r) => r.object_uri));
  const ordered = [...pinned, ...merged.filter((r) => r.activity_type !== "Create" || !pinnedUris.has(r.object_uri))].filter(
    // posts marked sensitive stay out unless she chose to see them, wherever they came from
    (r) => !r.warning || showing,
  );
  // a mostly-photo account opens on its photo grid; a Publik person's page looks like their own site
  const opensOnPhotos = !p.publik && mostlyPhotos(ordered);
  // a tab only for what there is; another Publik's tabs reach further back than its newest posts
  const inPage = new Set(ordered.map((r) => r.object_uri));
  const older = (p.older ?? []).filter((r) => !inPage.has(r.object_uri) && (!r.warning || showing));
  const groups = p.card?.groups ?? [];
  // a group (a Publik group, a Lemmy community): its boosts are its members' posts, shown as its own
  const joined = joinedGroups();
  const asGroup = joined.find((g) => g.actorUri === p.actorUri);
  const groupPage = p.group || asGroup ? { actorUri: p.actorUri, name: p.name, handle: p.handle, private: asGroup?.private ?? false } : null;
  const there = ["article", "episode", "photo", "reel", "video", "note"].filter((k) => [...ordered, ...older].some((r) => tabOf(r) === k && r.activity_type === "Create"));
  if (groups.length > 0) there.push("groups");
  const filter = stream && (stream === "all" || there.includes(stream)) ? stream : opensOnPhotos ? "photo" : "all";
  const listed =
    filter === "all" ? ordered : [...ordered, ...older].filter((r) => tabOf(r) === filter).sort((a, b) => Number(b.pinned ?? false) - Number(a.pinned ?? false) || (b.occurred_at ?? "").localeCompare(a.occurred_at ?? ""));
  const { rows: pictured, missing } = withAvatars(
    listed.map((item) => ({ item: withOrigin(item), depth: 0 as const, unknownParent: false, replyingToMine: false, rootId: item.id })),
  );
  if (missing.length > 0) after(() => fetchActorCards(missing).then(() => undefined));
  const { rows: quoted, missing: toCheck } = withQuotes(pictured);
  if (toCheck.length > 0) after(() => checkQuotes(toCheck));
  const { rows: streamRows, missing: noCard } = withLinkCards(quoted);
  if (noCard.length > 0) after(() => fetchLinkCards(noCard));
  // posts they deleted whose Delete never reached her: checked after the page, gone next time
  after(() => pruneGonePosts(p.actorUri).then(() => undefined).catch(() => undefined));
  const rows = streamRows.map((r) => r.item);
  const hasPrivate = rows.some((r) => r.boostable === false);
  // a Publik person's profile page is their own site; anyone else's lives on a server
  const home = p.url ?? p.actorUri;
  const host = (() => {
    try {
      return new URL(home).host;
    } catch {
      return null;
    }
  })();
  const followButton = (
    <ProfileFollowButton
      actorUri={p.actorUri}
      initial={follow?.state === "accepted" ? "accepted" : follow ? "pending" : "none"}
      locked={p.locked}
    />
  );
  const tabs = sectionTabs(filter, there, opensOnPhotos ? `/people/${encoded}?stream=all` : `/people/${encoded}`, (k) => `/people/${encoded}?stream=${k}`, {
    // Mastodon has sound files, not shows
    episode: p.publik ? "Podcast" : "Audio",
  });
  const cannotMessage = noDirectReason(p.actorUri);
  const actions = (
    <div className="flex items-start gap-2">
      {!cannotMessage && !hiddenActors().has(p.actorUri) && p.actorUri !== `${config.origin}/users/${config.handle}` && (
        <Link href={`/inbox?to=${encodeURIComponent(p.actorUri)}`} prefetch={false} className={buttonVariants({ variant: "secondary" })}>
          <Mail /> Message
        </Link>
      )}
      {followButton}
    </div>
  );
  const firstName = p.name.split(/\s+/)[0] || p.name;

  if (groupPage) {
    // a group is a place, not a person: its home, with whole conversations when its server shares them
    // a members-only group's server shows them to nobody; its members have every post and reply as a copy
    const talk = p.conversations ?? (groupPage.private ? conversationsFromCopies(listFollowingRows(p.actorUri)) : null);
    const groupRows = talk
      ? withAvatars(
          talk.flatMap(({ root, replies, pinned }) => [
            { item: { ...root, pinned }, depth: 0 as const, unknownParent: false, replyingToMine: false, rootId: root.id },
            ...replies.map((r) => ({ item: r, depth: 1 as const, unknownParent: false, replyingToMine: false, rootId: root.id })),
          ]),
        ).rows
      : streamRows;
    const member = follow?.state === "accepted";
    return (
      <GroupHome
        p={p}
        header={
          <AppHeader handle={config.displayHandle} me={getProfile()} unread={unreadCount()} activity={unreadActivityCounts().total} authed back="/?kind=groups" folio={{ section: "Groups", detail: p.name }} />
        }
        now={now}
        member={member}
        isPrivate={groupPage.private}
        times={groupRows.map((r) => r.item.occurred_at).filter((t): t is string => !!t)}
        joinButton={
          <ProfileFollowButton actorUri={p.actorUri} initial={member ? "accepted" : follow ? "pending" : "none"} locked={p.locked} group small />
        }
      >
        <Stream
          groups={joined}
          groupPage={groupPage}
          now={now}
          ownPosts={ownPostIds(groupRows.map((r) => r.item))}
          rows={groupRows}
          liked={likedUris()}
          boosted={boostedUris()}
          showFilters={false}
          label={`Conversations in ${p.name}`}
          empty={{
            title: "No conversations yet",
            text: member ? "Write the first post: it goes to every member." : "Nothing from this group has reached you yet.",
          }}
        />
      </GroupHome>
    );
  }
  // their sites that link back; looked at after the page, so a new one has its badge next time
  const { verified, due } = verifiedLinks(p, p.fields);
  if (due.length > 0) after(() => checkLinks(p, due));
  const externalLabel = p.publik ? `Visit ${host ?? "their site"}` : host ? `Open on ${host}` : "Open on their server";

  return (
    <main className="min-h-screen pb-24">
      {header}
      <div className={`${frame} flex flex-col gap-4 pt-6 sm:pt-9`}>
        {/* the same masthead as her own page (home's Profile pane), so a profile looks like a profile */}
        <PageHead title="Profile" aside={p.publik ? `On Publik · ${host ?? ""}` : `On ${host ?? "their server"}`} className="mb-3" />
        <StoryAvatar
          person
          stories={[]}
          name={p.name}
          handle={p.handle}
          avatarSrc={p.avatar}
          banner={p.header}
          remote
          bio={p.bio}
          tagline={p.card?.tagline}
          now={now}
          stats={{ posts: p.posts, readers: p.followers, following: p.following }}
          readers={<RemotePeopleSheet key="readers" actorUri={p.actorUri} which="readers" count={p.followers} name={firstName} />}
          following={<RemotePeopleSheet key="following" actorUri={p.actorUri} which="following" count={p.following} name={firstName} />}
          action={actions}
          extra={
            <>
              {cannotMessage && <p className="mb-3 text-[13.5px] text-muted-foreground">{NO_DIRECT_TEXT[cannotMessage]}</p>}
              <PersonFacts fields={p.fields} verified={verified} joined={p.joined} locked={p.locked} bot={p.bot} />
            </>
          }
          aside={
            <a href={home} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 hover:text-foreground">
              {externalLabel} <ExternalLink className="size-3.5" />
            </a>
          }
        />

        {tabs.length > 0 && <FilterTabs items={tabs} label={`Sections of ${p.name}`} />}
        {filter === "groups" ? (
          <PersonGroups groups={groups} host={firstName} joined={followStates(groups.map((g) => g.uri))} now={now} />
        ) : filter === "episode" && p.card?.podcast ? (
          <PersonPodcast show={p.card.podcast} rows={streamRows.map((r) => r.item)} />
        ) : (
          <Stream
            groups={joined}
            groupPage={groupPage}
            now={now}
            ownPosts={ownPostIds(streamRows.map((r) => r.item))}
            rows={streamRows}
            filter={filter}
            liked={likedUris()}
            boosted={boostedUris()}
            showFilters={false}
            layout={p.publik ? "columns" : "rows"}
            photoGrid
            label={`Posts by ${p.name}`}
            empty={
              follow?.state === "accepted"
                ? { title: "No posts yet", text: "Nothing from them has reached you yet. New posts land here and in your feed." }
                : { title: "No public posts to show", text: p.locked ? "Their posts are for followers. Follow them to see new ones here." : "Their server shares no recent public posts." }
            }
          />
        )}
        {filter !== "groups" && !(filter === "episode" && p.card?.podcast) && (
          <p className="pb-4 text-center text-[13px] text-muted-foreground">
            {follow?.state === "accepted"
              ? hasPrivate
                ? "Recent posts, including ones for followers."
                : "Recent posts."
              : "Recent public posts only."}{" "}
            <a href={home} target="_blank" rel="noopener noreferrer" className="underline-offset-2 hover:underline">
              {p.publik ? `See everything on ${host ?? "their site"}` : `See everything on ${host ?? "their server"}`}
            </a>
          </p>
        )}
      </div>
    </main>
  );
}

/** Which of these she follows, or has asked to. */
function followStates(uris: string[]): Map<string, "accepted" | "pending"> {
  const get = db.prepare("SELECT state FROM following WHERE actor_uri = ?");
  return new Map(
    uris.flatMap((u) => {
      const row = get.get(u) as { state: string } | undefined;
      return row ? [[u, row.state === "accepted" ? ("accepted" as const) : ("pending" as const)] as const] : [];
    }),
  );
}

/** what reached her first (it has replies and counts), then their outbox; newest first */
/** A boost from a profile cached before boosts kept their writer: find it from the copy kept then. */
function withOrigin(item: FollowingItem): FollowingItem {
  if (item.activity_type !== "Announce" || item.origin || !item.object_uri) return item;
  const seen = db.prepare("SELECT actor_uri FROM remote_objects WHERE object_uri = ?").get(item.object_uri) as
    | { actor_uri: string }
    | undefined;
  return seen ? { ...item, origin: { uri: seen.actor_uri, name: null, handle: null, avatar: null } } : item;
}

function mergeRows(local: FollowingItem[], remote: FollowingItem[]): FollowingItem[] {
  const key = (r: FollowingItem) => `${r.activity_type}:${r.object_uri ?? r.id}`;
  const seen = new Set(local.map(key));
  return [...local, ...remote.filter((r) => !seen.has(key(r)))]
    .sort((a, b) => (b.occurred_at ?? "").localeCompare(a.occurred_at ?? ""))
    .slice(0, 40);
}
