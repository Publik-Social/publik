/**
 * Groups on the fediverse (lib/groups for the data). Each group is a Group
 * actor at /users/{id}, beside her own Person. It follows FEP-1b12:
 *
 * - joining is a Follow of the group; the owner may approve each one
 * - posting is a public post that mentions the group (or answers a post
 *   the group shared); the group checks the author is a member
 * - a first post is passed on as a boost (Announce) to every member's
 *   server, so it shows up in their feeds as "boosted by Book club".
 *   Replies stay in the thread and on the group page, not in every feed:
 *   boosting each reply would flood Mastodon home timelines.
 * - an author's delete, or the owner removing a post, undoes the boost
 *
 * Handlers return true when an activity was about a group, so the inbox
 * in federation/index.ts can leave her own reading model alone.
 */
import type { Context, RequestContext } from "@fedify/fedify";
import {
  Accept,
  Announce,
  Article,
  Create,
  Delete,
  Endpoints,
  Follow,
  Image,
  Document,
  Video,
  Audio,
  Group as APGroup,
  Mention,
  Note,
  Object as APObject,
  Page,
  PUBLIC_COLLECTION,
  Reject,
  Tombstone,
  Undo,
  Update,
  isActor,
  type Activity,
  type Actor,
} from "@fedify/vocab";
import { revalidatePath } from "next/cache";
import { federation } from "@/federation";
import { memberLimit } from "@/lib/community";
import { config } from "@/lib/config";
import { db, transaction } from "@/db/client";
import { deleteMedia } from "@/lib/media";
import { getSetting, setSetting } from "@/lib/settings";
import { deleteInboxItem, upsertInboxItem } from "@/lib/social";
import { stripHtml } from "@/lib/text";
import { dueWeek, isQuiet, issueForPost, issueHtml, issueText, makeIssue, markQuiet, setIssuePost, weeklyIssueOn } from "@/lib/group-issues";
import { sendWelcome } from "@/lib/group-mail";
import { groupWords } from "@/lib/group-words";
import { endSessions, forgetEmailMember } from "@/lib/groups-by-email";
import { avatarFromActor, mediaFromJson } from "@/lib/threading";
import {
  closedGroupAt,
  countMembers,
  deleteGroup,
  getGroup,
  getGroupPost,
  getMember,
  groupCover,
  getGroupPostById,
  groupHandle,
  isByEmail,
  isMembersOnly,
  listGroupPosts,
  groupPostsForObject,
  insertGroupPost,
  listGroups,
  groupsOn,
  listMembers,
  listThreads,
  newGroupLocalId,
  postDecision,
  removeMember,
  setAnnounceId,
  setGroupPostState,
  setMemberState,
  trustMember,
  updateGroupPostCopy,
  upsertMember,
  type Group,
  type GroupMember,
  type GroupPost,
} from "@/lib/groups";

type Ctx = Context<unknown>;

/** A context for sending outside a request (server actions, approvals). */
export function groupContext(): Ctx {
  return federation.createContext(new Request(config.origin + "/"), undefined);
}

/** Fetch remote things signed with her key: authorized-fetch servers refuse unsigned requests. */
async function loaders(ctx: Ctx) {
  return { documentLoader: await ctx.getDocumentLoader({ identifier: config.handle }), contextLoader: ctx.contextLoader };
}

/** An ISO time as Temporal.Instant, or nothing where the runtime has no Temporal yet. */
function instant(iso: string | null | undefined): Temporal.Instant | undefined {
  try {
    return iso ? Temporal.Instant.from(iso) : undefined;
  } catch {
    return undefined;
  }
}

/** `published`, left out entirely when there's no Temporal (vocab constructors test the key). */
function when(iso: string | null | undefined): { published?: Temporal.Instant } {
  const published = instant(iso);
  return published ? { published } : {};
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** Plain text to paragraphs, links left as text. */
function paragraphs(text: string): string {
  return text
    .trim()
    .split(/\n{2,}/)
    .map((p) => `<p>${escapeHtml(p).replace(/\n/g, "<br/>")}</p>`)
    .join("");
}

/** The actor document: name, description with the rules, and the usual inbox/outbox/followers. */
export async function buildGroupActor(ctx: Ctx, group: Group): Promise<APGroup> {
  const keyPairs = await ctx.getActorKeyPairs(group.id);
  const rules = group.rules.trim() ? `<p><strong>${groupWords(group.language).rules}</strong></p>${paragraphs(group.rules)}` : "";
  return new APGroup({
    id: ctx.getActorUri(group.id),
    preferredUsername: group.id,
    name: group.name,
    summary: `${paragraphs(group.summary)}${rules}` || undefined,
    url: new URL(`/groups/${group.id}`, ctx.canonicalOrigin),
    // "I approve each person": servers show a lock and send the Follow as a request
    manuallyApprovesFollowers: group.join_mode === "approve" || isMembersOnly(group),
    // members only: kept out of directories and search. Publik also reads this
    // as "send posts here privately" (a group that approves each person and
    // isn't discoverable).
    ...(isMembersOnly(group) && { discoverable: false, indexable: false }),
    inbox: ctx.getInboxUri(group.id),
    outbox: ctx.getOutboxUri(group.id),
    followers: ctx.getFollowersUri(group.id),
    following: ctx.getFollowingUri(group.id),
    endpoints: new Endpoints({ sharedInbox: ctx.getInboxUri() }),
    publicKey: keyPairs[0]?.cryptographicKey,
    // the cover photo: apps show it as the group's header and its picture
    ...coverImages(ctx, group),
    ...when(group.created_at),
  });
}

function coverImages(ctx: Ctx, group: Group) {
  const cover = groupCover(group);
  if (!cover) return {};
  const image = () => new Image({ url: new URL(cover.url, ctx.canonicalOrigin), mediaType: cover.mime });
  return { icon: image(), image: image() };
}

/** Members as delivery recipients (the followers collection). */
export function groupFollowerRecipients(groupId: string) {
  return listMembers(groupId, "member").filter((m) => !isByEmail(m.actor_uri)).map((m) => ({
    id: new URL(m.actor_uri),
    inboxId: new URL(m.inbox_uri),
    endpoints: m.shared_inbox ? { sharedInbox: new URL(m.shared_inbox) } : null,
  }));
}

export function groupFollowerCount(groupId: string): number {
  return countMembers(groupId);
}

/** A post the owner writes as the group (welcome post, rules, announcements). */
export function buildGroupNote(ctx: Ctx, post: GroupPost): Note {
  const group = getGroup(post.group_id);
  const members = isMembersOnly(group);
  const issue = post.local_id && group ? issueForPost(post.id) : null;
  if (isByEmail(post.actor_uri)) return buildEmailMemberNote(ctx, post);
  return new Note({
    id: new URL(post.object_uri),
    attribution: ctx.getActorUri(post.group_id),
    audience: ctx.getActorUri(post.group_id),
    ...(members ? { to: ctx.getFollowersUri(post.group_id) } : { to: PUBLIC_COLLECTION, cc: ctx.getFollowersUri(post.group_id) }),
    content: issue && group ? issueHtml(group, issue) : post.content ? paragraphs(post.content) : undefined,
    ...when(post.published_at),
    url: new URL(`/groups/${post.group_id}#${post.id}`, ctx.canonicalOrigin),
  });
}

/**
 * What someone wrote who joined with an email. They have no account to send
 * it from, so it goes out as the group's own post, "Johan wrote: …", in a
 * public group too.
 */
function buildEmailMemberNote(ctx: Ctx, post: GroupPost): Note {
  const members = isMembersOnly(getGroup(post.group_id));
  const parent = post.in_reply_to ? getGroupPost(post.group_id, post.in_reply_to) : null;
  // whoever is answered hears about it, when it's someone on another server
  const answered = !members && parent && !parent.local_id && parent.actor_handle ? new URL(parent.actor_uri) : null;
  const followers = ctx.getFollowersUri(post.group_id);
  return new Note({
    id: new URL(post.object_uri),
    attribution: ctx.getActorUri(post.group_id),
    audience: ctx.getActorUri(post.group_id),
    ...(members ? { to: followers } : { to: PUBLIC_COLLECTION, ccs: answered ? [followers, answered] : [followers] }),
    tags: answered ? [new Mention({ href: answered, name: parent!.actor_handle! })] : [],
    content: `<p>${wroteLine(post)}</p>${paragraphs(post.content ?? "")}`,
    replyTarget: parent ? (members && !parent.local_id ? copyUriFor(ctx, parent) : new URL(parent.object_uri)) : null,
    ...when(post.published_at),
    url: new URL(`/groups/${post.group_id}#${post.id}`, ctx.canonicalOrigin),
  });
}

/** "Johan wrote:", in the group's language. */
function wroteLine(post: GroupPost): string {
  const words = groupWords(getGroup(post.group_id)?.language);
  return `${escapeHtml(post.actor_name || words.someone)} ${words.wrote}`;
}

/** Sends one of the group's own posts to every member. */
async function sendGroupNote(ctx: Ctx, post: GroupPost): Promise<void> {
  const members = isMembersOnly(getGroup(post.group_id));
  const followers = ctx.getFollowersUri(post.group_id);
  await ctx.sendActivity(
    { identifier: post.group_id },
    "followers",
    new Create({
      id: new URL("#create", post.object_uri),
      actor: ctx.getActorUri(post.group_id),
      ...(members ? { to: followers } : { to: PUBLIC_COLLECTION, cc: followers }),
      object: buildGroupNote(ctx, post),
    }),
    { preferSharedInbox: true },
  );
}

/* ------------------------------------------------------------------ *
 * Sending
 * ------------------------------------------------------------------ */

function recipientOf(m: GroupMember) {
  return { id: new URL(m.actor_uri), inboxId: new URL(m.inbox_uri), endpoints: m.shared_inbox ? { sharedInbox: new URL(m.shared_inbox) } : null };
}

function announceIdFor(ctx: Ctx, post: GroupPost): URL {
  return new URL(`#announce/${post.id}`, ctx.getActorUri(post.group_id));
}

/* ---- members-only groups: private copies instead of boosts ---- *
 * A private post can't be boosted, so the group sends each one again as
 * its own post ("Lea wrote: …"), addressed to its members only. Replies
 * are copied too, answering the copy of what they answer, so members can
 * follow the whole conversation. Copies live at /users/{group}/copies/{id}.
 */

/* ---- the host's own feed ---- *
 * The host isn't one of the members a post is sent to, so what the group
 * passes on is kept in her feed here, as the group's boost of the original
 * (in a members-only group too: she has the original, not a copy of it).
 */

/** The post itself as JSON-LD: from its author's Create, or made from what the group kept. */
async function originalJson(ctx: Ctx, post: GroupPost): Promise<string> {
  if (post.local_id) return JSON.stringify(await buildGroupNote(ctx, post).toJsonLd());
  const create = await authorCreate(ctx, post);
  const object = await create?.getObject({ ...(await loaders(ctx)), suppressError: true });
  if (object?.id?.href === post.object_uri) return JSON.stringify(await object.toJsonLd());
  const note = new Note({
    id: new URL(post.object_uri),
    attribution: new URL(post.actor_uri),
    to: isMembersOnly(getGroup(post.group_id)) ? ctx.getActorUri(post.group_id) : PUBLIC_COLLECTION,
    content: post.content ? paragraphs(post.content) : undefined,
    ...when(post.published_at),
  });
  return JSON.stringify(await note.toJsonLd());
}

/** A post the group passes on, in the host's feed. `json` when the post is at hand. Never keeps it from the members. */
async function keepForHost(ctx: Ctx, post: GroupPost, json?: string): Promise<void> {
  // her own posts aren't in her feed
  if (post.actor_uri === ctx.getActorUri(config.handle).href) return;
  try {
    const group = getGroup(post.group_id);
    const objectJson = json ?? (await originalJson(ctx, post));
    upsertInboxItem({
      // what she wrote as the group is the group's own post, not a boost
      activityType: post.local_id ? "Create" : "Announce",
      actorUri: ctx.getActorUri(post.group_id).href,
      actorName: group?.name,
      actorHandle: groupHandle(post.group_id),
      objectUri: post.object_uri,
      content: isByEmail(post.actor_uri) ? `${post.actor_name} ${groupWords(group?.language).wrote}\n\n${post.content ?? ""}` : post.content,
      inReplyTo: post.in_reply_to,
      occurredAt: post.created_at,
      objectJson,
    });
    revalidatePath("/");
  } catch (e) {
    console.error("[groups] couldn't keep a post for the host:", e);
  }
}

function dropForHost(ctx: Ctx, post: GroupPost): void {
  deleteInboxItem(post.object_uri, ctx.getActorUri(post.group_id).href);
}

/**
 * Before the host was part of their own group, they could join it
 * from outside like anyone. As its host too they'd have it all double: twice
 * in the post box and the member list, and each post as the member's copy
 * beside the host's. The membership goes, with what it brought.
 */
export function endOwnMemberships(): void {
  const ctx = groupContext();
  const me = ctx.getActorUri(config.handle).href;
  for (const group of listGroups()) {
    const uri = ctx.getActorUri(group.id).href;
    const followed = db.prepare("SELECT 1 FROM following WHERE actor_uri = ?").get(uri);
    if (!followed && !getMember(group.id, me)) continue;
    transaction(() => {
      removeMember(group.id, me);
      db.prepare("DELETE FROM following WHERE actor_uri = ?").run(uri);
      // the host's own rows (keepForHost) have no activity id
      db.prepare("DELETE FROM inbox_items WHERE actor_uri = ? AND activity_type = 'Announce' AND activity_id IS NOT NULL").run(uri);
      const copies = `${uri}/copies/`;
      // her answers to a copy now stand under the post itself
      const answers = db.prepare("SELECT id, in_reply_to FROM posts WHERE substr(in_reply_to, 1, ?) = ?").all(copies.length, copies) as { id: string; in_reply_to: string }[];
      for (const a of answers) {
        const original = postOfCopy(ctx, group.id, a.in_reply_to);
        if (original) db.prepare("UPDATE posts SET in_reply_to = ? WHERE id = ?").run(original.object_uri, a.id);
      }
      db.prepare("DELETE FROM inbox_items WHERE actor_uri = ? AND substr(object_uri, 1, ?) = ?").run(uri, copies.length, copies);
    });
    revalidatePath("/", "layout");
  }
}

/** Once: what was shared before the host's feed had it. */
export async function fillHostFeed(): Promise<void> {
  if (getSetting("host_feed_filled")) return;
  const ctx = groupContext();
  for (const group of listGroups()) {
    for (const post of listGroupPosts(group.id, "shared")) {
      if (!post.in_reply_to || isMembersOnly(group)) await keepForHost(ctx, post);
    }
  }
  setSetting("host_feed_filled", "1");
}

export function copyUriFor(ctx: Ctx, post: Pick<GroupPost, "group_id" | "id">): URL {
  return new URL(`${ctx.getActorUri(post.group_id).href}/copies/${post.id}`);
}

/** The group post a copy address stands for, or null. */
export function postOfCopy(ctx: Ctx, groupId: string, uri: string | null | undefined): GroupPost | null {
  if (!uri) return null;
  const prefix = `${ctx.getActorUri(groupId).href}/copies/`;
  if (!uri.startsWith(prefix)) return null;
  const post = getGroupPostById(uri.slice(prefix.length));
  return post && post.group_id === groupId ? post : null;
}

function attachmentOf(m: { url: string; type: string; mime: string; alt: string }) {
  const fields = { url: new URL(m.url), mediaType: m.mime.includes("*") ? undefined : m.mime, name: m.alt || undefined };
  return m.type === "video" ? new Video(fields) : m.type === "audio" ? new Audio(fields) : m.type === "image" ? new Image(fields) : new Document(fields);
}

export function buildCopyNote(ctx: Ctx, post: GroupPost): Note {
  const parent = post.in_reply_to ? getGroupPost(post.group_id, post.in_reply_to) : null;
  const words = groupWords(getGroup(post.group_id)?.language);
  const who = escapeHtml(post.actor_name || post.actor_handle || words.someone);
  const title = post.title ? `<p><strong>${escapeHtml(post.title)}</strong></p>` : "";
  let media: { url: string; type: string; mime: string; alt: string }[] = [];
  try {
    media = post.media_json ? JSON.parse(post.media_json) : [];
  } catch {}
  return new Note({
    id: copyUriFor(ctx, post),
    attribution: ctx.getActorUri(post.group_id),
    audience: ctx.getActorUri(post.group_id),
    to: ctx.getFollowersUri(post.group_id),
    content: `<p><a href="${escapeHtml(post.actor_uri)}">${who}</a> ${words.wrote}</p>${title}${post.content ? paragraphs(post.content) : ""}`,
    attachments: media.map(attachmentOf),
    replyTarget: parent ? (parent.local_id ? new URL(parent.object_uri) : copyUriFor(ctx, parent)) : null,
    ...when(post.published_at),
  });
}

async function sendCopy(ctx: Ctx, post: GroupPost, kind: "create" | "update" | "delete"): Promise<void> {
  const group = ctx.getActorUri(post.group_id);
  const id = new URL(`#${kind}/${post.id}/${Date.now()}`, group);
  const to = ctx.getFollowersUri(post.group_id);
  const activity =
    kind === "delete"
      ? new Delete({ id, actor: group, to, object: new Tombstone({ id: copyUriFor(ctx, post) }) })
      : kind === "update"
        ? new Update({ id, actor: group, to, object: buildCopyNote(ctx, post) })
        : new Create({ id, actor: group, to, object: buildCopyNote(ctx, post), ...when(new Date().toISOString()) });
  if (kind === "create") setAnnounceId(post.id, copyUriFor(ctx, post).href);
  await ctx.sendActivity({ identifier: post.group_id }, "followers", activity, { preferSharedInbox: true });
}

/** Tell someone, from the group, why their post wasn't shared (a direct message). */
async function tellAuthor(ctx: Ctx, groupId: string, actor: Actor | null, actorUri: string, text: string): Promise<void> {
  const group = ctx.getActorUri(groupId);
  const handle = handleOf(actor, actorUri);
  const note = new Note({
    id: new URL(`#notice/${Date.now()}`, group),
    attribution: group,
    to: new URL(actorUri),
    tags: [new Mention({ href: new URL(actorUri), name: handle })],
    content: `<p><span class="h-card"><a href="${escapeHtml(actorUri)}" class="u-url mention">@<span>${escapeHtml(handle.split("@")[1] ?? "")}</span></a></span> ${escapeHtml(text)}</p>`,
    ...when(new Date().toISOString()),
  });
  const recipient = actor?.id ? actor : await lookupActor(ctx, actorUri);
  if (!recipient) return;
  await ctx
    .sendActivity({ identifier: groupId }, recipient, new Create({ id: new URL(`#notice-create/${Date.now()}`, group), actor: group, to: new URL(actorUri), object: note }))
    .catch((e) => console.error("[groups] couldn't tell the author:", e));
}

/** Pass a post on to every member: a boost of the original, which stays on its author's server. */
export async function shareGroupPost(ctx: Ctx, post: GroupPost): Promise<void> {
  await keepForHost(ctx, post);
  if (post.local_id) return sendGroupNote(ctx, post);
  if (isMembersOnly(getGroup(post.group_id))) return sendCopy(ctx, post, "create");
  const group = ctx.getActorUri(post.group_id);
  const id = announceIdFor(ctx, post);
  setAnnounceId(post.id, id.href);
  await ctx.sendActivity(
    { identifier: post.group_id },
    "followers",
    new Announce({
      id,
      actor: group,
      object: new URL(post.object_uri),
      to: PUBLIC_COLLECTION,
      ccs: [ctx.getFollowersUri(post.group_id), new URL(post.actor_uri)],
      ...when(new Date().toISOString()),
    }),
    { preferSharedInbox: true },
  );
  // Lemmy, PieFed and NodeBB want the author's activity itself. Mastodon
  // ignores this second boost (it already has the first one).
  const create = await authorCreate(ctx, post);
  if (create) await announceActivity(ctx, post, create, "create");
}

async function authorCreate(ctx: Ctx, post: GroupPost): Promise<Create | null> {
  if (!post.create_json) return null;
  try {
    return await Create.fromJsonLd(JSON.parse(post.create_json), await loaders(ctx));
  } catch {
    return null;
  }
}

/** Pass on an author's activity (their Create or Update) whole, as forum apps expect. */
async function announceActivity(ctx: Ctx, post: GroupPost, activity: Create | Update, kind: string): Promise<void> {
  const group = ctx.getActorUri(post.group_id);
  await ctx
    .sendActivity(
      { identifier: post.group_id },
      "followers",
      new Announce({
        id: new URL(`#announce-${kind}/${post.id}${kind === "create" ? "" : `/${Date.now()}`}`, group),
        actor: group,
        object: activity,
        to: PUBLIC_COLLECTION,
        cc: ctx.getFollowersUri(post.group_id),
      }),
      { preferSharedInbox: true },
    )
    .catch((e) => console.error(`[groups] couldn't pass on the ${kind}:`, e));
}

/** Take a post back out of members' feeds: undo the boost. Its author keeps it. */
export async function unshareGroupPost(ctx: Ctx, post: GroupPost): Promise<void> {
  dropForHost(ctx, post);
  if (post.local_id) {
    // the group's own post, so the group deletes it
    const group = ctx.getActorUri(post.group_id);
    const to = isMembersOnly(getGroup(post.group_id)) ? ctx.getFollowersUri(post.group_id) : PUBLIC_COLLECTION;
    const object = new Tombstone({ id: new URL(post.object_uri) });
    await ctx.sendActivity({ identifier: post.group_id }, "followers", new Delete({ id: new URL("#delete", post.object_uri), actor: group, to, object }), { preferSharedInbox: true });
    return;
  }
  if (!post.announce_id) return;
  if (isMembersOnly(getGroup(post.group_id))) return sendCopy(ctx, post, "delete");
  const group = ctx.getActorUri(post.group_id);
  await ctx.sendActivity(
    { identifier: post.group_id },
    "followers",
    new Undo({
      id: new URL(`#undo/${post.id}/${Date.now()}`, group),
      actor: group,
      object: new Announce({ id: new URL(post.announce_id), actor: group, object: new URL(post.object_uri) }),
      to: PUBLIC_COLLECTION,
      cc: ctx.getFollowersUri(post.group_id),
    }),
    { preferSharedInbox: true },
  );
}

/**
 * Close a group: tell every member's server the account is gone (Delete of
 * the actor), then drop its data. Recipients are listed before the members
 * go; the keys stay so the queued Delete can still be signed.
 */
export async function closeGroup(ctx: Ctx, groupId: string): Promise<void> {
  const group = ctx.getActorUri(groupId);
  const recipients = groupFollowerRecipients(groupId);
  if (recipients.length > 0) {
    await ctx
      .sendActivity(
        { identifier: groupId },
        recipients,
        new Delete({
          id: new URL(`#delete/${Date.now()}`, group),
          actor: group,
          object: group,
          to: PUBLIC_COLLECTION,
        }),
        { preferSharedInbox: true },
      )
      .catch((e) => console.error("[groups] couldn't tell servers the group closed:", e));
  }
  db.prepare("DELETE FROM inbox_items WHERE actor_uri = ?").run(group.href);
  const cover = deleteGroup(groupId);
  if (cover) deleteMedia(cover);
}

/** What a closed group's address answers with: gone, not "never existed". */
export function closedGroupTombstone(ctx: Ctx, groupId: string): Tombstone | null {
  const at = closedGroupAt(groupId);
  if (!at) return null;
  const deleted = instant(at);
  return new Tombstone({ id: ctx.getActorUri(groupId), ...(deleted ? { deleted } : {}) });
}

/**
 * The group's recent posts, for its outbox: what Mastodon and Lemmy show on
 * a first visit. Members' posts as the boosts that passed them on, the
 * group's own posts as Creates.
 */
export function groupOutboxItems(ctx: Ctx, groupId: string): (Announce | Create)[] {
  // a members-only group shows nothing to the world
  if (isMembersOnly(getGroup(groupId))) return [];
  const group = ctx.getActorUri(groupId);
  return listThreads(groupId, 20).map((post) =>
    post.local_id
      ? new Create({
          id: new URL("#create", post.object_uri),
          actor: group,
          to: PUBLIC_COLLECTION,
          cc: ctx.getFollowersUri(groupId),
          object: buildGroupNote(ctx, post),
          ...when(post.published_at),
        })
      : new Announce({
          id: post.announce_id ? new URL(post.announce_id) : announceIdFor(ctx, post),
          actor: group,
          object: new URL(post.object_uri),
          to: PUBLIC_COLLECTION,
          cc: ctx.getFollowersUri(groupId),
          ...when(post.last_activity),
        }),
  );
}

/** Publish a post as the group and send it to every member. */
/**
 * Monday's weekly issues (lib/group-issues.ts), from the minute clock: for
 * each group that wants them, last week's issue goes out as a group post.
 */
export async function sendWeeklyIssues(now = Date.now()): Promise<void> {
  for (const group of listGroups()) {
    if (!weeklyIssueOn(group)) continue;
    const weekOf = dueWeek(group.id, now);
    if (!weekOf || isQuiet(group.id, weekOf)) continue;
    const issue = makeIssue(group.id, weekOf);
    if (!issue) {
      markQuiet(group.id, weekOf);
      continue;
    }
    try {
      await publishGroupNote(groupContext(), group.id, issueText(group, issue), (post) => setIssuePost(group.id, issue.number, post.id));
      revalidatePath(`/groups/${group.id}`);
    } catch (error) {
      console.error("[groups] weekly issue delivery failed:", error);
    }
  }
}

export async function publishGroupNote(ctx: Ctx, groupId: string, body: string, beforeSend?: (post: GroupPost) => void): Promise<GroupPost> {
  const localId = newGroupLocalId();
  const objectUri = ctx.getObjectUri(APObject, { id: localId }).href;
  const { post } = insertGroupPost({
    groupId,
    objectUri,
    localId,
    actorUri: ctx.getActorUri(groupId).href,
    actorHandle: `@${groupId}@${new URL(config.origin).host}`,
    actorName: getGroup(groupId)?.name ?? groupId,
    content: body,
    state: "shared",
  });
  beforeSend?.(post);
  await keepForHost(ctx, post);
  await sendGroupNote(ctx, post);
  return post;
}

/** What a member who joined with an email wrote on the group's page. "wait": the host reads a first post first. */
export async function postByEmailMember(ctx: Ctx, group: Group, member: GroupMember, text: string, answers: GroupPost | null): Promise<"share" | "wait" | "refuse"> {
  const decision = postDecision(group, member.actor_uri, answers != null);
  if (decision === "refuse") return decision;
  const localId = newGroupLocalId();
  const { post } = insertGroupPost({
    groupId: group.id,
    objectUri: ctx.getObjectUri(APObject, { id: localId }).href,
    localId,
    actorUri: member.actor_uri,
    actorName: member.name,
    content: text,
    inReplyTo: answers?.object_uri ?? null,
    state: decision === "wait" ? "waiting" : "shared",
  });
  if (decision === "share") await shareGroupPost(ctx, post);
  return decision;
}

/** They take a post of theirs back, or all of them when they leave. */
export async function deleteByEmailMember(ctx: Ctx, post: GroupPost): Promise<void> {
  const shared = post.state === "shared";
  setGroupPostState(post.id, "deleted");
  // this was the only copy: nothing of what they said stays
  db.prepare("UPDATE group_posts SET content = NULL, title = NULL, media_json = NULL WHERE id = ?").run(post.id);
  if (shared) await unshareGroupPost(ctx, post);
}

/** Answer a join request: Accept lets them in, Reject turns them away (or removes them). */
export async function answerJoin(ctx: Ctx, member: GroupMember, accept: boolean): Promise<void> {
  if (isByEmail(member.actor_uri)) {
    // nobody is told they were turned away, removed or blocked
    if (accept) await sendWelcome(member.group_id, member.actor_uri);
    return;
  }
  const group = ctx.getActorUri(member.group_id);
  const follow = new Follow({
    id: member.follow_activity ? new URL(member.follow_activity) : null,
    actor: new URL(member.actor_uri),
    object: group,
  });
  const Kind = accept ? Accept : Reject;
  await ctx.sendActivity(
    { identifier: member.group_id },
    recipientOf(member),
    new Kind({
      id: new URL(`#${accept ? "accept" : "reject"}/${encodeURIComponent(member.actor_uri)}/${Date.now()}`, group),
      actor: group,
      object: follow,
    }),
  );
}

/* ------------------------------------------------------------------ *
 * Inbox
 * ------------------------------------------------------------------ */

/** Which group an actor URI names, if any. */
function groupOfUri(ctx: Ctx, uri: string | null | undefined): Group | null {
  if (!uri) return null;
  const parsed = ctx.parseUri(new URL(uri));
  return parsed?.type === "actor" ? getGroup(parsed.identifier) : null;
}

function handleOf(actor: Actor | null, actorUri: string): string {
  return `@${actor?.preferredUsername?.toString() ?? "unknown"}@${new URL(actorUri).host}`;
}

/** A Follow of one of the groups: join, ask to join, or be turned away. */
export async function onGroupFollow(ctx: Ctx, follow: Follow): Promise<boolean> {
  const group = groupOfUri(ctx, follow.objectId?.href);
  if (!group) return false;
  if (follow.id == null || follow.actorId == null) return true;
  const actor = await follow.getActor(await loaders(ctx));
  if (actor == null) throw new Error("joiner not found");
  const actorUri = follow.actorId.href;
  const avatar = await avatarFromActor(ctx, actor).catch(() => null);
  const existing = getMember(group.id, actorUri);
  // groups are turned off: members stay, nobody new gets in
  const closed = !groupsOn() && existing?.state !== "member";
  // a full group (memberLimit) keeps new people waiting, for the owner to let in when there's room
  const lets = group.join_mode === "open" && countMembers(group.id) < memberLimit();
  const state = existing?.state === "blocked" ? "blocked" : existing?.state === "member" || lets ? "member" : "pending";
  const member: Omit<GroupMember, "joined_at" | "trusted"> = {
    group_id: group.id,
    actor_uri: actorUri,
    inbox_uri: actor.inboxId?.href ?? actorUri,
    shared_inbox: actor.endpoints?.sharedInbox?.href ?? null,
    follow_activity: follow.id.href,
    handle: handleOf(actor, actorUri),
    name: actor.name?.toString() ?? null,
    avatar,
    state,
  };
  if (closed) {
    await answerJoin(ctx, { ...member, trusted: 0, joined_at: new Date().toISOString() }, false);
    return true;
  }
  upsertMember(member);
  const saved = getMember(group.id, actorUri)!;
  if (saved.state === "member") await answerJoin(ctx, saved, true);
  else if (saved.state === "blocked") await answerJoin(ctx, saved, false);
  revalidatePath(`/groups/${group.id}`);
  return true;
}

/** Undo of a Follow of a group: they left (or withdrew their request). */
export function onGroupUnfollow(ctx: Ctx, actorUri: string, followedUri: string | null | undefined): boolean {
  const group = groupOfUri(ctx, followedUri);
  if (!group) return false;
  removeMember(group.id, actorUri);
  revalidatePath(`/groups/${group.id}`);
  return true;
}

export function isOwnGroup(ctx: Ctx, uri: string): boolean {
  return groupOfUri(ctx, uri) != null;
}

/**
 * Her own post, edit or delete, for a group she runs: taken in here, as if it
 * had come through the group's inbox. False when the group isn't hers.
 */
export async function passToOwnGroup(ctx: RequestContext<unknown>, groupUri: string, activity: Activity): Promise<boolean> {
  if (!isOwnGroup(ctx, groupUri)) return false;
  const me = ctx.getActorUri(config.handle).href;
  if (activity instanceof Create) {
    const object = await activity.getObject(await loaders(ctx));
    if (object) await onGroupCreate(ctx, activity, object, (await ctx.getActor(config.handle)) as Actor | null);
  } else if (activity instanceof Update) {
    const object = await activity.getObject(await loaders(ctx));
    if (object) await onGroupUpdate(ctx, activity, object, me);
  } else if (activity instanceof Delete && activity.objectId) {
    await onGroupDelete(ctx, activity.objectId.href, me);
  }
  return true;
}

/** Every URI a post is addressed to or mentions. */
async function addresseesOf(ctx: Ctx, create: Create, object: APObject): Promise<Set<string>> {
  const out = new Set<string>();
  for (const u of [...create.toIds, ...create.ccIds, ...object.toIds, ...object.ccIds, ...object.audienceIds]) out.add(u.href);
  try {
    for await (const tag of object.getTags(await loaders(ctx))) {
      if (tag instanceof Mention && tag.href) out.add(tag.href.href);
    }
  } catch {
    // tags that can't be read just don't count
  }
  return out;
}

function isPublic(addressees: Set<string>): boolean {
  return addressees.has(PUBLIC_COLLECTION.href) || addressees.has("as:Public") || addressees.has("Public");
}

/**
 * A post that may be for a group: it mentions the group, or answers a post
 * the group shared. Members' posts are recorded; first posts are boosted.
 * Returns true when any group took it in.
 */
export async function onGroupCreate(ctx: Ctx, create: Create, object: APObject, actor: Actor | null): Promise<boolean> {
  if (create.actorId == null || object.id == null) return false;
  const groups = listGroups();
  if (groups.length === 0) return false;
  const actorUri = create.actorId.href;
  // a post can only be posted by its own author, and must name one
  if (object.attributionId == null || object.attributionId.href !== actorUri) return false;
  const addressees = await addresseesOf(ctx, create, object);
  const parent = object.replyTargetId?.href ?? null;
  let took = false;
  for (const group of groups) {
    const groupUri = ctx.getActorUri(group.id).href;
    const members = isMembersOnly(group);
    // in a members-only group, members answer the group's copy of a post
    const parentPost = parent ? (postOfCopy(ctx, group.id, parent) ?? getGroupPost(group.id, parent)) : null;
    const inThread = parentPost != null && parentPost.state === "shared";
    if (!addressees.has(groupUri) && !inThread && !namesGroupInText(object, group.id, groupUri)) continue;
    if (members) {
      // a public post would be public anyway: the group won't share it, and says why
      if (isPublic(addressees)) {
        if (getMember(group.id, actorUri)?.state === "member" && !getGroupPost(group.id, object.id.href)) {
          await tellAuthor(ctx, group.id, actor, actorUri, groupWords(group.language).notShared(group.name));
        }
        continue;
      }
    } else if (!isPublic(addressees)) {
      // a public group: a private post stays private, never shared
      continue;
    }
    if (getGroupPost(group.id, object.id.href)) continue;
    // only an answer inside one of the group's own threads is a reply; an answer
    // to an outside post starts a new conversation and follows the group's rules
    const isReply = inThread;
    // the host needs no membership and no check
    const decision = actorUri === ctx.getActorUri(config.handle).href ? "share" : postDecision(group, actorUri, isReply);
    if (decision === "refuse") continue;
    const objectJson = JSON.stringify(await object.toJsonLd());
    const media = mediaFromJson(objectJson);
    const { post, created } = insertGroupPost({
      groupId: group.id,
      objectUri: object.id.href,
      actorUri,
      actorHandle: handleOf(actor, actorUri),
      actorName: actor?.name?.toString() ?? null,
      actorAvatar: actor ? await avatarFromActor(ctx, actor).catch(() => null) : null,
      title: object instanceof Article || object instanceof Page ? (object.name?.toString() ?? null) : null,
      content: object.content ? stripGroupMention(stripHtml(object.content.toString()), group.id) : null,
      mediaJson: media.length > 0 ? JSON.stringify(media) : null,
      url: object.url instanceof URL ? object.url.href : object.id.href,
      // a reply to something the group never had still belongs to the group's front page
      inReplyTo: inThread ? parentPost!.object_uri : null,
      state: decision === "wait" ? "waiting" : "shared",
      publishedAt: object.published?.toString() ?? null,
      createJson: JSON.stringify(await create.toJsonLd()),
    });
    took = true;
    // members-only groups copy replies too: nobody else can show them to members
    if (created && decision === "share" && (!post.in_reply_to || members)) await shareGroupPost(ctx, post);
    revalidatePath(`/groups/${group.id}`);
  }
  return took;
}

/**
 * Apps that don't turn "@bookclub@host" into a real mention (Publik itself,
 * for now) still name the group in the text, or link to it. That counts.
 */
function namesGroupInText(object: APObject, groupId: string, groupUri: string): boolean {
  const html = object.content?.toString() ?? "";
  if (!html) return false;
  const host = new URL(groupUri).host;
  const text = stripHtml(html).toLowerCase();
  return text.includes(`@${groupId}@${host}`.toLowerCase()) || html.includes(`href="${groupUri}"`) || html.includes(`href="${new URL(`/groups/${groupId}`, groupUri).href}"`);
}

/** Mastodon starts a group post with "@bookclub"; the group page doesn't need to repeat it. */
function stripGroupMention(text: string, groupId: string): string {
  return text.replace(new RegExp(`(^|\\s)@${groupId}(@[^\\s]+)?(?=\\s|$)`, "gi"), "$1").replace(/[ \t]{2,}/g, " ").trim();
}

/** An author's edit: refresh the group page's copy. */
export async function onGroupUpdate(ctx: Ctx, update: Update, object: APObject, actorUri: string): Promise<boolean> {
  if (object.id == null) return false;
  const rows = groupPostsForObject(object.id.href).filter((p) => p.actor_uri === actorUri);
  if (rows.length === 0) return false;
  const objectJson = JSON.stringify(await object.toJsonLd());
  const media = mediaFromJson(objectJson);
  for (const row of rows) {
    updateGroupPostCopy(object.id.href, actorUri, {
      title: object instanceof Article || object instanceof Page ? (object.name?.toString() ?? null) : row.title,
      content: object.content ? stripGroupMention(stripHtml(object.content.toString()), row.group_id) : row.content,
      mediaJson: media.length > 0 ? JSON.stringify(media) : null,
    });
    const edited = getGroupPostById(row.id);
    if (edited?.state === "shared" && (!edited.in_reply_to || isMembersOnly(getGroup(row.group_id)))) await keepForHost(ctx, edited, objectJson);
    // forum apps only see the edit when the group passes it on; members of a
    // members-only group get the copy changed
    if (row.state === "shared" && isMembersOnly(getGroup(row.group_id))) {
      const fresh = getGroupPostById(row.id);
      if (fresh) await sendCopy(ctx, fresh, "update").catch((e) => console.error("group copy update failed:", e));
    } else if (row.state === "shared" && !row.in_reply_to) await announceActivity(ctx, row, update, "update");
    revalidatePath(`/groups/${row.group_id}`);
  }
  return true;
}

/** Its author deleted it: drop it from the group, and undo the boost. */
export async function onGroupDelete(ctx: Ctx, objectUri: string, actorUri: string): Promise<boolean> {
  const rows = groupPostsForObject(objectUri).filter((p) => p.actor_uri === actorUri);
  for (const row of rows) {
    if (row.state === "shared") await unshareGroupPost(ctx, row).catch((e) => console.error("group unshare failed:", e));
    setGroupPostState(row.id, "deleted");
    revalidatePath(`/groups/${row.group_id}`);
  }
  return rows.length > 0;
}

/* ------------------------------------------------------------------ *
 * The owner's moderation, used by app/groups/actions.ts
 * ------------------------------------------------------------------ */

export async function approveMember(ctx: Ctx, groupId: string, actorUri: string): Promise<void> {
  const member = getMember(groupId, actorUri);
  if (!member || member.state === "member") return;
  setMemberState(groupId, actorUri, "member");
  // the host already looked at them: their posts don't need a second check
  trustMember(groupId, actorUri);
  await answerJoin(ctx, { ...member, state: "member" }, true);
}

/** Decline a request, or remove a member: they stop getting the group's posts and can ask again. */
export async function dropMember(ctx: Ctx, groupId: string, actorUri: string): Promise<void> {
  const member = getMember(groupId, actorUri);
  if (!member) return;
  removeMember(groupId, actorUri);
  if (isByEmail(actorUri)) forgetEmailMember(groupId, actorUri);
  await answerJoin(ctx, member, false);
}

/** Block: removed, can't rejoin, and their posts are no longer taken in. */
export async function blockMember(ctx: Ctx, groupId: string, actorUri: string): Promise<void> {
  const member = getMember(groupId, actorUri);
  if (!member) return;
  setMemberState(groupId, actorUri, "blocked");
  if (isByEmail(actorUri)) endSessions(groupId, actorUri);
  await answerJoin(ctx, member, false).catch((e) => console.error("group block notice failed:", e));
}

export async function approvePost(ctx: Ctx, post: GroupPost): Promise<void> {
  if (post.state !== "waiting") return;
  setGroupPostState(post.id, "shared");
  trustMember(post.group_id, post.actor_uri);
  if (!post.in_reply_to || post.local_id || isMembersOnly(getGroup(post.group_id))) await shareGroupPost(ctx, { ...post, state: "shared" });
}

export async function removePost(ctx: Ctx, post: GroupPost): Promise<void> {
  const wasShared = post.state === "shared";
  setGroupPostState(post.id, "removed");
  if (wasShared) await unshareGroupPost(ctx, post);
}

/** Look up an actor for a member row (used when an actor isn't embedded). */
export async function lookupActor(ctx: Ctx, uri: string): Promise<Actor | null> {
  const found = await ctx.lookupObject(uri, await loaders(ctx)).catch(() => null);
  return isActor(found) ? found : null;
}
