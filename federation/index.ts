/**
 * Publik's federation: one actor on one domain, engine = Fedify.
 * KV, queue and actor keys all live in SQLite. Inbound activities persist to
 * `inbox_items` (the reading model); outbound posts deliver Create to followers.
 */
import { VERSION } from "@/lib/version";
import { suggestMe } from "@/lib/suggest";
import {
  createFederation,
  generateCryptoKeyPair,
} from "@fedify/fedify";
import { SqliteKvStore, SqliteMessageQueue } from "@fedify/sqlite";
import {
  Accept,
  Announce,
  Article,
  Create,
  Delete,
  Document,
  Endpoints,
  Follow,
  Group,
  Hashtag,
  Image,
  InteractionPolicy,
  InteractionRule,
  LanguageString,
  Like,
  Mention,
  Move,
  Note,
  Object as APObject,
  Person,
  PropertyValue,
  PUBLIC_COLLECTION,
  QuoteAuthorization,
  QuoteRequest,
  Tombstone,
  Reject,
  Undo,
  Update,
  Video,
  isActor,
  type Activity,
} from "@fedify/vocab";
import { groupIsMembersOnly, noteGroupPrivacy } from "@/lib/joined-groups";
import { revalidatePath } from "next/cache";
import { db } from "@/db/client";
import { backfillParent, avatarFromActor, mediaFromJson } from "@/lib/threading";
import { kindForMedia } from "@/lib/attachments";
import { essayNoteHtml, essayNoteOfJson, inlineAlts } from "@/lib/note-essay";
import { episodeNoteHtml, episodeOf } from "@/lib/episode-note";
import { answeredIn, audioOf, getShow, origin as myOrigin, pictureOf, playPath } from "@/lib/podcast";
import { leadingTime } from "@/lib/time-code";
import { config, ENV_ORIGIN } from "@/lib/config";
import { getProfile } from "@/lib/profile";
import { isDirectMessage } from "@/lib/addressing";
import { getPost, type Post } from "@/lib/posts";
import { getDirectSent, keepIfKnown, markDirectDelivery, type DirectSent } from "@/lib/direct";
import { getArticle, outsideHtml } from "@/lib/articles";
import { hashtagsIn, linkHashtags, tagHref } from "@/lib/hashtags";
import { type Context as FedifyContext, type RequestContext as FedifyRequestContext } from "@fedify/fedify";
import {
  countFollowers,
  deleteInboxItem,
  deriveKind,
  findInboxByObjectUri,
  markFollowingAccepted,
  removeFollowing,
  removeUndone,
  upsertInboxItem,
} from "@/lib/social";
import { bylineHolds, sameServer } from "@/lib/authorship";
import { answerQuote, giveStamp, quotable, quoteGone, quoteOf, stampById } from "@/lib/quotes";
import { sendQuoteAgain } from "@/lib/quote-exchange";
import { randomUUID } from "node:crypto";
import { localPostIdOf } from "@/lib/activity";
import { doorsOpen, oldAddresses } from "@/lib/arriving";
import { handleMove } from "@/lib/moves";
import { isBlocked } from "@/lib/muted";
import { fetchActorCards } from "@/lib/actor-cards";
import { backfillFollowed } from "@/lib/follow-backfill";
import { isFollower, liveStories } from "@/lib/stories";
import { deleteRemoteStory } from "@/lib/remote-stories";
import { removeGone } from "@/lib/prune-gone";
import { fieldValueHtml } from "@/lib/profile-links";
import { listPinned } from "@/lib/pins";
import { countPosts, listPostsPaged } from "@/lib/posts";
import {
  addFollower,
  dropFollowRequest,
  forgetNewFollower,
  isLocked,
  recordFollowRequest,
  recordNewFollower,
  type FollowReplyDeps,
} from "@/lib/follow-requests";
import {
  getGroup,
  getGroupPostByLocalId,
  isClosedGroupId,
  isSentToGroup,
  isMembersOnly,
  isGroupId,
  removeGoneMember,
  removeMemberByFollow,
} from "@/lib/groups";
import {
  buildGroupActor,
  buildGroupNote,
  closedGroupTombstone,
  groupFollowerCount,
  groupFollowerRecipients,
  groupOutboxItems,
  isOwnGroup,
  onGroupCreate,
  passToOwnGroup,
  onGroupDelete,
  onGroupFollow,
  onGroupUnfollow,
  onGroupUpdate,
} from "@/federation/groups";



export const federation = createFederation({
  kv: new SqliteKvStore(db),
  queue: new SqliteMessageQueue(db),
  // local two-instance testing only (e.g. stories between localhost:3200 and
  // :3201). Off by default: fetching private addresses is an SSRF risk.
  allowPrivateAddress: process.env.PUBLIK_ALLOW_PRIVATE_ADDRESS === "1",
  // behind a host proxy (Render) the request may arrive on an internal
  // address, so ids are minted on PUBLIC_ORIGIN when it is set. Without it,
  // the request's address is used (x-forwarded-host is honoured, proxy.ts),
  // which is the address recorded at setup.
  origin: process.env.NODE_ENV === "production" && ENV_ORIGIN ? ENV_ORIGIN : undefined,
});

/* ------------------------------------------------------------------ *
 * Single actor: one handle on one custom domain.
 * ------------------------------------------------------------------ */

federation
  .setActorDispatcher("/users/{identifier}", async (context, identifier) => {
    // a group she runs (federation/groups) lives beside her at /users/{id}
    const group = identifier !== config.handle ? getGroup(identifier) : null;
    if (group) return buildGroupActor(context, group);
    // a closed group answers 410 Gone, so servers drop it
    if (identifier !== config.handle && isClosedGroupId(identifier)) return closedGroupTombstone(context, identifier);
    if (identifier !== config.handle) return null; // 404 for anyone else
    const profile = getProfile();
    const keyPairs = await context.getActorKeyPairs(identifier);
    return new Person({
      id: context.getActorUri(identifier),
      name: profile.name,
      summary: profile.bio,
      preferredUsername: identifier,
      // her earlier accounts: this lets them send their followers here (lib/arriving)
      aliases: oldAddresses().map((a) => new URL(a.uri)),
      // "Approve new followers": servers show a lock and send Follow as a request
      manuallyApprovesFollowers: isLocked(),
      url: new URL("/", context.url),
      // the avatar: her uploaded image served from the app, absolute for the fediverse
      ...(profile.avatarUrl
        ? {
            icon: new Image({
              url: new URL(profile.avatarUrl, context.url),
              ...(profile.avatarMime ? { mediaType: profile.avatarMime } : {}),
            }),
          }
        : {}),
      // the wide header image, and her links/facts (Mastodon's profile fields)
      ...(profile.headerUrl
        ? {
            image: new Image({
              url: new URL(profile.headerUrl, context.url),
              ...(profile.headerMime ? { mediaType: profile.headerMime } : {}),
            }),
          }
        : {}),
      attachments: profile.fields.map((f) => new PropertyValue({ name: f.name, value: fieldValueHtml(f.value) })),
      inbox: context.getInboxUri(identifier),
      outbox: context.getOutboxUri(identifier),
      followers: context.getFollowersUri(identifier),
      following: context.getFollowingUri(identifier),
      // her pinned posts
      featured: context.getFeaturedUri(identifier),
      endpoints: new Endpoints({ sharedInbox: context.getInboxUri() }),
      publicKey: keyPairs[0].cryptographicKey,
      // her stories, for other Publik servers (followers only; see lib/stories)
      streams: [context.getCollectionUri("stories", { identifier })],
    });
  })
  /**
   * Persist actor keys across restarts — otherwise every reboot orphans
   * signatures for every follower (keys kept cleanly separable).
   */
  .setKeyPairsDispatcher(async (_context, identifier) => {
    // her own keys, and one set per group she runs (or closed: its goodbye is signed too)
    if (identifier !== config.handle && !isGroupId(identifier) && !isClosedGroupId(identifier)) return [];
    const rows = db
      .prepare("SELECT idx, private_jwk, public_jwk FROM actor_keys WHERE identifier = ? ORDER BY idx")
      .all(identifier) as { idx: number; private_jwk: string; public_jwk: string }[];
    if (rows.length > 0) {
      const pairs: CryptoKeyPair[] = [];
      for (const row of rows) {
        const privateKey = await crypto.subtle
          .importKey("jwk", JSON.parse(row.private_jwk), { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, true, ["sign"])
          .catch(() => null);
        const publicKey = await crypto.subtle
          .importKey("jwk", JSON.parse(row.public_jwk), { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, true, ["verify"])
          .catch(() => null);
        if (privateKey && publicKey) pairs.push({ privateKey, publicKey });
      }
      if (pairs.length > 0) return pairs;
      db.prepare("DELETE FROM actor_keys WHERE identifier = ?").run(identifier);
    }
    const { privateKey, publicKey } = await generateCryptoKeyPair();
    const privateJwk = await crypto.subtle.exportKey("jwk", privateKey);
    const publicJwk = await crypto.subtle.exportKey("jwk", publicKey);
    db.prepare(
      "INSERT OR REPLACE INTO actor_keys (identifier, idx, private_jwk, public_jwk) VALUES (?, 0, ?, ?)",
    ).run(identifier, JSON.stringify(privateJwk), JSON.stringify(publicJwk));
    return [{ privateKey, publicKey }];
  });

/* ------------------------------------------------------------------ *
 * Collections: followers + following (needed for "followers" delivery).
 * ------------------------------------------------------------------ */

/*
 * "Follow from your own app": a reader's server (Mastodon, another Publik)
 * asks hers over WebFinger where to send someone who wants to follow an
 * account from here. The answer is her own profile view of that account,
 * with its Follow button: /people/{uri}, {uri} being "name@host" or a link.
 */
federation.setWebFingerLinksDispatcher((context) => [
  {
    rel: "http://ostatus.org/schema/1.0/subscribe",
    template: `${context.getActorUri(config.handle).origin}/people/{uri}`,
  },
]);

federation
  .setFollowersDispatcher("/users/{identifier}/followers", async (_context, identifier) => {
    // a group's followers are its members: everyone its boosts go to
    if (identifier !== config.handle && isGroupId(identifier)) return { items: groupFollowerRecipients(identifier) };
    if (identifier !== config.handle) return null;
    const rows = db
      .prepare("SELECT follower_uri, inbox_uri, shared_inbox FROM followers")
      .all() as { follower_uri: string; inbox_uri: string; shared_inbox: string | null }[];
    return {
      items: rows.map((r) => ({
        id: new URL(r.follower_uri),
        inboxId: new URL(r.inbox_uri),
        endpoints: r.shared_inbox ? { sharedInbox: new URL(r.shared_inbox) } : undefined,
      })),
    };
  })
  .setCounter((_context, identifier) =>
    identifier === config.handle ? countFollowers() : isGroupId(identifier) ? groupFollowerCount(identifier) : 0,
  )
  // who is in a group is nobody else's business: the list is only used to send
  // the group's posts, never served. Her own readers list stays as it was.
  .authorize((_context, identifier) => !isGroupId(identifier) || identifier === config.handle);

federation
  .setFollowingDispatcher("/users/{identifier}/following", async (_context, identifier) => {
    if (identifier !== config.handle && isGroupId(identifier)) return { items: [] }; // a group follows nobody
    if (identifier !== config.handle) return null;
    const rows = db
      .prepare("SELECT actor_uri FROM following WHERE state = 'accepted'")
      .all() as { actor_uri: string }[];
    return { items: rows.map((r) => new URL(r.actor_uri)) };
  })
  .setCounter((_context, identifier) =>
    identifier !== config.handle
      ? 0
      : (db.prepare("SELECT COUNT(*) AS n FROM following WHERE state = 'accepted'").get() as { n: number }).n,
  );

/* ------------------------------------------------------------------ *
 * Outbox: registered so actor/outbox URIs resolve.
 * ------------------------------------------------------------------ */

federation.setOutboxDispatcher("/users/{identifier}/outbox", async (context, identifier) => {
  if (identifier !== config.handle) return isGroupId(identifier) ? { items: groupOutboxItems(context, identifier) } : null;
  // her newest public posts, as the Creates her followers received, so
  // other servers (and other Publik profiles) can show her page. Never
  // followers-only posts, stories or replies: those reach followers only.
  const { posts } = listPostsPaged(undefined, 40, { visitor: true });
  const items = await Promise.all(
    posts
      .filter((p) => !p.in_reply_to)
      .slice(0, 20)
      .map(async (post) => {
        const object = await buildPostObject(context, post);
        return new Create({
          id: new URL("#create", object.id ?? new URL("/", config.origin)),
          actor: context.getActorUri(config.handle),
          tos: object.toIds,
          ccs: object.ccIds,
          published: safeInstant(post.published_at),
          object,
        });
      }),
  );
  return { items };
});

/** Her pinned posts (lib/pins), which other servers show at the top of her profile. */
federation.setFeaturedDispatcher("/users/{identifier}/featured", async (context, identifier) => {
  if (identifier !== config.handle) return null;
  return { items: await Promise.all(listPinned().map((post) => buildPostObject(context, post))) };
});

/* ------------------------------------------------------------------ *
 * Canonical store -> ActivityPub mapping. One dispatcher,
 * one URL per post: Note (note), Note + Image attachments (photo),
 * Article (canonical url; a followers-only essay goes as a Note, see
 * lib/note-essay), Video + poster (video, no server transcoding),
 * Note + audio (a podcast episode, see lib/episode-note).
 * Stories never federate.
 * ------------------------------------------------------------------ */

function escapeHtmlText(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\n/g, "<br/>");
}

/** The h-card link Mastodon renders as @name, followed by a space. */
function mentionHtml(actor: URL, handle: string): string {
  return `<span class="h-card" translate="no"><a href="${escapeHtmlText(actor.href)}" class="u-url mention">@<span>${escapeHtmlText(handle.replace(/^@/, "").split("@")[0])}</span></a></span> `;
}

/**
 * Her words as HTML. Web addresses become links, written the way Mastodon
 * writes them: without that, other apps show neither link nor card. A reply's
 * opening time ("12:40 My grandmother…") goes to that moment of the episode it
 * answers. Hashtags become links the way Mastodon writes them; `tags` on the
 * object is what files the post under them there.
 */
function bodyHtml(post: Post): string {
  const moment = post.in_reply_to ? leadingTime(post.body) : null;
  const answers = post.in_reply_to && moment ? db.prepare("SELECT object_json FROM inbox_items WHERE object_uri = ? AND activity_type = 'Create'").get(post.in_reply_to) as { object_json: string | null } | undefined : undefined;
  const episodes = `${myOrigin()}/podcast/`;
  const linked = escapeHtmlText(post.body).replaceAll(/(https?:\/\/)((?:(?!&[lg]t;)[^\s<"])+(?:(?!&[lg]t;)[^\s<.,;:!?)\]'"]))/g, (url, scheme, rest) =>
    url.startsWith(episodes) ? `<a href="${url}">${rest}</a>` : `<a href="${url}" rel="nofollow noopener"><span class="invisible">${scheme}</span>${rest}</a>`,
  );
  const html = linkHashtags(linked, (tag) => `<a href="${tagUrl(tag).href}" class="mention hashtag" rel="tag">#<span>${tag.slice(1)}</span></a>`);
  const episode = episodeOf(answers?.object_json);
  if (!moment || !episode) return html;
  return html.replace(/^\s*[\d:]+/, (time) => `<a href="${escapeHtmlText(`${episode.url}?t=${moment.at}`).replace(/"/g, "&quot;")}">${time.trim()}</a>`);
}

const tagUrl = (tag: string) => new URL(tagHref(tag), `${myOrigin()}/`);

function safeInstant(iso: string | null): Temporal.Instant | undefined {
  try {
    return iso ? Temporal.Instant.from(iso) : undefined;
  } catch {
    return undefined;
  }
}

export async function buildPostObject(
  context: FedifyRequestContext<unknown>,
  post: Post,
): Promise<APObject> {
  const objectId = context.getObjectUri(APObject, { id: post.id });
  // a reply names its parent, mentions the author (so it lands in their
  // notifications) and copies them in; everyone else is the usual audience
  const replyAuthor = post.in_reply_to && post.reply_to_actor ? new URL(post.reply_to_actor) : null;
  // a members-only group: the post goes to the group alone, privately
  const privateGroup = post.to_group && post.to_group_private ? new URL(post.to_group) : null;
  const inGroup = post.to_group && (post.visibility !== "private" || privateGroup) ? new URL(post.to_group) : null;
  // answering the group's own post: it is already the one copied in
  const group = inGroup && inGroup.href !== replyAuthor?.href ? inGroup : null;
  const followers = context.getFollowersUri(config.handle);
  // an essay for supporters has only its opening in the body, so nothing after it is told
  const hashtags = hashtagsIn(post.body);
  const base = {
    id: objectId,
    attribution: context.getActorUri(config.handle),
    // public: to Public, cc followers. Followers-only (published while her
    // profile was private): to followers, never Public, so servers keep it
    // off public timelines and won't let anyone boost it.
    ...(privateGroup
      ? { tos: [privateGroup], ccs: replyAuthor && replyAuthor.href !== privateGroup.href ? [replyAuthor] : [] }
      : post.visibility === "private"
      ? { tos: [followers], ccs: replyAuthor ? [replyAuthor] : [] }
      : inGroup
        ? // a group post is for the group: addressed to it (and whoever it
          // answers), readable by anyone but kept out of her followers' feeds
          { tos: [inGroup], ccs: [PUBLIC_COLLECTION, ...(replyAuthor && replyAuthor.href !== inGroup.href ? [replyAuthor] : [])] }
        : { tos: [PUBLIC_COLLECTION], ccs: [followers, ...(replyAuthor ? [replyAuthor] : [])] }),
    published: safeInstant(post.published_at),
    // servers show "edited" and replace their copy when this moves forward
    updated: safeInstant(post.edited_at),
    ...(replyAuthor && { replyTarget: new URL(post.in_reply_to!) }),
    ...((replyAuthor || group || hashtags.length > 0) && {
      tags: [
        ...(replyAuthor ? [new Mention({ href: replyAuthor, name: post.reply_to_handle ?? undefined })] : []),
        // posted to a group she joined: the group passes it on to its members
        ...(group ? [new Mention({ href: group, name: post.to_group_handle ?? undefined })] : []),
        // without these a post isn't under its hashtags on other servers
        ...hashtags.map((tag) => new Hashtag({ href: tagUrl(tag), name: tag })),
      ],
    }),
    ...(inGroup && { audience: inGroup }),
    // who may quote it: anyone when it's public, else nobody but her (lib/quotes)
    interactionPolicy: new InteractionPolicy({
      canQuote: new InteractionRule({ automaticApproval: quotable(post) ? PUBLIC_COLLECTION : context.getActorUri(config.handle) }),
    }),
  };
  // a new conversation in a group names the group, the way Mastodon members do
  const groupMention = group && !replyAuthor && post.to_group_handle ? mentionHtml(group, post.to_group_handle) : "";
  const mention = (replyAuthor && post.reply_to_handle ? mentionHtml(replyAuthor, post.reply_to_handle) : "") + groupMention;
  // whose post it quotes; a refused one is only a link
  const quote = quoteOf(post.id);
  const quoteUrl = quote && escapeHtmlText((JSON.parse(quote.card_json) as { url: string }).url).replace(/"/g, "&quot;");
  // for apps that don't know quotes; those that do hide this class
  const quoteLine = quoteUrl ? `<p class="quote-inline">RE: <a href="${quoteUrl}">${quoteUrl}</a></p>` : "";
  const content = post.body || mention ? `<p>${mention}${bodyHtml(post)}</p>${quoteLine}` : undefined;
  // the text, plus the same text labelled with its language (contentMap),
  // which apps use to filter and translate
  const text = (html: string | undefined) =>
    !html ? {} : post.language ? { contents: [html, new LanguageString(html, post.language)] } : { content: html };

  if (post.kind === "video") {
    const video = post.media.find((m) => m.media_type === "video");
    const poster = post.media.find((m) => m.media_type !== "video");
    return new Video({
      ...base,
      url: video ? new URL(video.path, context.url) : undefined,
      mediaType: video ? video.mime : undefined,
      // servers use these to show a portrait clip at its shape
      width: video?.width ?? undefined,
      height: video?.height ?? undefined,
      ...text(content),
      image: poster ? new Image({ url: new URL(poster.path, context.url), mediaType: poster.mime }) : undefined,
    }) as unknown as APObject;
  }
  const sound = post.episode && audioOf(post);
  if (post.episode && sound) {
    const at = (path: string) => new URL(path, context.url);
    const picture = pictureOf(post);
    const url = at(`/podcast/${post.episode.number}`);
    const html = episodeNoteHtml(
      {
        number: post.episode.number,
        title: post.title ?? "Untitled",
        show: getShow()?.title ?? getProfile().name,
        seconds: post.episode.seconds || null,
        lead: post.episode.lead,
        quote: post.episode.quote,
        quoteAt: post.episode.quote_at,
        audio: at(playPath(post)).href,
        picture: picture && at(picture.path).href,
        url: url.href,
        answers: answeredIn(post, { publicOnly: true }).map(({ uri, at }) => ({ uri, at })),
      },
      post.body,
    );
    return new Note({
      ...base,
      ...text(html),
      url,
      attachments: [
        // servers fetch their own copy from here, so it isn't counted as a download
        new Document({ url: at(sound.path), mediaType: sound.mime, name: post.title ?? undefined, icon: picture ? new Image({ url: at(picture.path) }) : undefined }),
      ],
    }) as unknown as APObject;
  }
  if (post.full_article) {
    const article = getArticle(post.id);
    const origin = new URL("/", context.url).href.replace(/\/$/, "");
    // the whole article, readable in apps that render it (Misskey, Akkoma,
    // WordPress…); Mastodon shows the title, the subtitle and a link card
    // for url, built from the reading page's Open Graph tags
    const html = article ? outsideHtml(article, origin) : "";
    if (post.visibility === "private") {
      const alts = inlineAlts(html);
      return new Note({
        ...base,
        name: post.title ?? undefined,
        ...text(essayNoteHtml(post.title ?? "", post.subtitle, html)),
        url: post.slug ? new URL(`/a/${post.slug}`, context.url) : undefined,
        image: post.cover ? new Image({ url: new URL(post.cover.path, context.url), mediaType: post.cover.mime.includes("/") ? post.cover.mime : undefined }) : undefined,
        // the cover comes first (attachMedia puts it there)
        attachments: post.media
          .filter((m) => m.media_type !== "video")
          .map(
            (m) =>
              new Image({
                url: new URL(m.path, context.url),
                mediaType: m.mime.includes("/") ? m.mime : undefined,
                name: m.alt_text ?? alts.get(m.id),
              }),
          ),
      }) as unknown as APObject;
    }
    return new Article({
      ...base,
      name: post.title ?? undefined,
      summary: post.subtitle ?? undefined,
      ...text(html || content),
      url: post.slug ? new URL(`/a/${post.slug}`, context.url) : undefined,
      image: post.cover
        ? new Image({ url: new URL(post.cover.path, context.url), mediaType: post.cover.mime.includes("/") ? post.cover.mime : undefined })
        : undefined,
    }) as unknown as APObject;
  }
  if (post.kind === "article") {
    return new Article({
      ...base,
      name: post.title ?? undefined,
      url: post.url ? new URL(post.url) : undefined,
      ...text(content),
    }) as unknown as APObject;
  }
  const attachments = post.media.map(
    (m) =>
      new Image({
        url: new URL(m.path, context.url),
        mediaType: m.mime.includes("/") ? m.mime : undefined,
        name: m.alt_text ?? undefined,
      }),
  );
  const quoted = quote && quote.state !== "refused" ? new URL(quote.quoted_uri) : null;
  return new Note({
    ...base,
    ...text(content),
    attachments,
    ...(quoted && { quote: quoted, quoteUrl: quoted }),
    ...(quote?.stamp && { quoteAuthorization: new URL(quote.stamp) }),
  }) as unknown as APObject;
}

/**
 * Deliver one of her post activities (Create / Update / Delete) to its
 * whole audience: her followers via shared inboxes, plus, for a reply,
 * the author being answered (they may not follow her). An unreachable
 * reply author is a failure, because reaching them is the point of a reply.
 */
export async function sendToAudience(context: FedifyRequestContext<unknown>, post: Post, activity: Activity) {
  // a group post goes to the group (which passes it to its members), not to her followers
  const inGroup = Boolean(post.to_group) && (post.visibility !== "private" || post.to_group_private);
  if (!inGroup) await context.sendActivity({ identifier: config.handle }, "followers", activity, { preferSharedInbox: true });
  // posted to a group: the group gets it and passes it on. Reaching it is the
  // point, so an unreachable group is a failure. It goes first: an answered
  // person whose server is down mustn't keep it from everyone else.
  if (inGroup && post.to_group && (post.to_group !== post.reply_to_actor || isOwnGroup(context, post.to_group))) {
    // a group she runs lives here: nothing to send
    if (!(await passToOwnGroup(context, post.to_group, activity))) {
      const documentLoader = await context.getDocumentLoader({ identifier: config.handle });
      const group = await context.lookupObject(post.to_group, { documentLoader });
      if (!isActor(group) || group.id == null) throw new Error(`group not found: ${post.to_group}`);
      await context.sendActivity({ identifier: config.handle }, group, activity);
    }
  }
  // answering herself in a group: the group has it, and there's nobody else to tell
  const toHerself = inGroup && post.reply_to_actor === context.getActorUri(config.handle).href;
  if (post.reply_to_actor && !toHerself && !isOwnGroup(context, post.reply_to_actor)) {
    const documentLoader = await context.getDocumentLoader({ identifier: config.handle });
    const author = await context.lookupObject(post.reply_to_actor, { documentLoader });
    if (!isActor(author) || author.id == null) throw new Error(`reply author not found: ${post.reply_to_actor}`);
    await context.sendActivity({ identifier: config.handle }, author, activity);
  }
}

/* ------------------------------------------------------------------ *
 * Direct messages she sends (lib/direct). Addressed to the other person
 * only, with a Mention so Mastodon files it as a private mention (its
 * DMs); never Public, never followers. Served only to that person.
 * ------------------------------------------------------------------ */

export function buildDirectNote(context: FedifyContext<unknown>, message: DirectSent): Note {
  const to = new URL(message.to_actor);
  const mention = message.to_handle ? mentionHtml(to, message.to_handle) : "";
  return new Note({
    id: context.getObjectUri(Note, { id: message.id }),
    attribution: context.getActorUri(config.handle),
    to,
    replyTarget: message.in_reply_to ? new URL(message.in_reply_to) : undefined,
    tags: [new Mention({ href: to, name: message.to_handle ?? undefined })],
    content: `<p>${mention}${escapeHtmlText(message.body)}</p>`,
    // servers fetch pictures without saying who asks, so like those in a
    // followers-only post they are protected by an address nobody can guess
    attachments: message.media.map(
      (m) =>
        new Image({
          url: new URL(m.path, config.origin),
          mediaType: m.mime.includes("/") ? m.mime : undefined,
          name: m.alt_text ?? undefined,
          width: m.width ?? undefined,
          height: m.height ?? undefined,
        }),
    ),
    published: safeInstant(message.created_at),
  });
}

federation
  .setObjectDispatcher(Note, "/messages/{id}", (context, { id }) => {
    const message = getDirectSent(id);
    return message ? buildDirectNote(context, message) : null;
  })
  // only the person it was sent to, proving it with a signed request
  .authorize(async (context, { id }) => {
    const message = getDirectSent(id);
    if (!message) return false;
    const documentLoader = await context.getDocumentLoader({ identifier: config.handle });
    const owner = await context.getSignedKeyOwner({ documentLoader }).catch(() => null);
    return owner?.id?.href === message.to_actor;
  });

const DIRECT_TIMEOUT_MS = 15_000;

async function sendDirect(message: DirectSent): Promise<void> {
  const ctx = federation.createContext(new Request(config.origin + "/"), undefined);
  const documentLoader = await ctx.getDocumentLoader({ identifier: config.handle });
  const recipient = await ctx.lookupObject(message.to_actor, { documentLoader });
  if (!isActor(recipient) || recipient.id == null) throw new Error(`recipient not found: ${message.to_actor}`);
  const note = buildDirectNote(ctx, message);
  await ctx.sendActivity(
    { identifier: config.handle },
    recipient,
    new Create({
      id: new URL("#create", note.id ?? new URL("/", config.origin)),
      actor: ctx.getActorUri(config.handle),
      to: new URL(message.to_actor),
      object: note,
    }),
    { immediate: true },
  );
}

/**
 * Send a stored direct message to its one recipient; the row records how it
 * went. Sent right away, not through the queue: queued counts as sent, so a
 * server that's down would never show as "Not delivered". Sending the same
 * message again is harmless, it keeps its id.
 */
export async function deliverDirect(id: string): Promise<"ok" | "failed" | "skipped"> {
  const message = getDirectSent(id);
  if (!message) return "skipped";
  let state: "ok" | "failed" = "failed";
  const sending = sendDirect(message);
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      sending,
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error("timeout")), DIRECT_TIMEOUT_MS);
      }),
    ]);
    state = "ok";
  } catch (error) {
    console.error("direct message delivery failed:", error);
    // a slow server may still take it after she has stopped waiting
    void sending.then(() => markDirectDelivery(id, "ok")).catch(() => {});
  } finally {
    clearTimeout(timer);
  }
  markDirectDelivery(id, state);
  return state;
}

/**
 * Ask the server of the person these messages went to (all to one person) to
 * delete them. False when that server can't be reached now; once it has
 * answered, the queue keeps trying. The messages can then go from here.
 */
export async function tellDirectDeleted(messages: DirectSent[]): Promise<boolean> {
  if (messages.length === 0) return true;
  const ctx = federation.createContext(new Request(config.origin + "/"), undefined);
  const to = messages[0].to_actor;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const documentLoader = await ctx.getDocumentLoader({ identifier: config.handle });
    const recipient = await Promise.race([
      ctx.lookupObject(to, { documentLoader }),
      new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), DIRECT_TIMEOUT_MS);
      }),
    ]);
    if (!isActor(recipient) || recipient.id == null) return false;
    for (const message of messages) {
      const id = ctx.getObjectUri(Note, { id: message.id });
      await ctx.sendActivity(
        { identifier: config.handle },
        recipient,
        new Delete({ id: new URL("#delete", id), actor: ctx.getActorUri(config.handle), to: new URL(to), object: new Tombstone({ id }) }),
      );
    }
    return true;
  } catch (error) {
    console.error("direct message delete failed:", error);
    return false;
  } finally {
    clearTimeout(timer);
  }
}

/* ------------------------------------------------------------------ *
 * Publik-to-Publik: who we are, and her stories for her followers.
 * ------------------------------------------------------------------ */

federation.setNodeInfoDispatcher("/nodeinfo/2.1", () => ({
  software: { name: "publik", version: VERSION },
  protocols: ["activitypub"],
  usage: { users: { total: 1, activeMonth: 1, activeHalfyear: 1 }, localPosts: countPosts(), localComments: 0 },
  // other Publik servers read this to know they can ask for stories;
  // publik.social reads `suggest`, there only while she wants to be suggested (lib/suggest)
  metadata: { publik: { stories: true, ...(suggestMe() && { suggest: config.displayHandle }) } },
}));

/**
 * A story's text for other Publik servers. Its look rides along as a data
 * attribute on the paragraph (Publik to Publik only; anything else just
 * reads the text). A story with a look but no text still sends the empty
 * paragraph, so the look arrives.
 */
function storyContent(post: Post): string | undefined {
  if (!post.body && !post.story_style) return undefined;
  const look = post.story_style ? ` data-publik-story="${JSON.stringify(post.story_style).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;")}"` : "";
  return `<p${look}>${escapeHtmlText(post.body)}</p>`;
}

/** A story as a Note for her followers' servers: never Public, with endTime = expiry. */
export function buildStoryObject(context: FedifyRequestContext<unknown>, post: Post): Note {
  return new Note({
    id: context.getObjectUri(APObject, { id: post.id }),
    attribution: context.getActorUri(config.handle),
    to: context.getFollowersUri(config.handle),
    content: storyContent(post),
    published: safeInstant(post.published_at ?? post.created_at),
    endTime: safeInstant(post.expires_at),
    attachments: post.media.map((m) =>
      m.media_type === "video"
        ? new Video({ url: new URL(m.path, context.url), mediaType: m.mime, name: m.alt_text ?? undefined })
        : new Image({ url: new URL(m.path, context.url), mediaType: m.mime.includes("/") ? m.mime : undefined, name: m.alt_text ?? undefined }),
    ),
  });
}

federation
  .setOrderedCollectionDispatcher("stories", Note, "/users/{identifier}/stories", async (context, values) => {
    if (values.identifier !== config.handle) return null;
    return { items: liveStories().map((post) => buildStoryObject(context, post)) };
  })
  .setCounter((_context, values) => (values.identifier === config.handle ? liveStories().length : null))
  .authorize(async (context, values) => {
    if (values.identifier !== config.handle) return false;
    // one person per Publik install: the signing actor is the viewer
    const documentLoader = await context.getDocumentLoader({ identifier: config.handle });
    const owner = await context.getSignedKeyOwner({ documentLoader }).catch(() => null);
    return isFollower(owner?.id?.href);
  });

federation
  .setObjectDispatcher(APObject, "/posts/{id}", async (context, { id }) => {
    // a post written as one of her groups (ids start with "g", lib/groups)
    const groupPost = id.startsWith("g") ? getGroupPostByLocalId(id) : null;
    // a members-only group's posts went to its members only: not served to anyone else
    if (groupPost) return groupPost.state === "shared" && !isMembersOnly(getGroup(groupPost.group_id)) ? buildGroupNote(context, groupPost) : null;
    const post = await getPost(id);
    if (!post || post.kind === "story" || post.published_at == null) return null;
    return buildPostObject(context, post);
  })
  // a followers-only post is served only to a signed request from one of
  // her followers (as stories are); public posts stay open to everyone
  .authorize(async (context, { id }) => {
    const post = getPost(id);
    if (!post || post.visibility !== "private") return true;
    const documentLoader = await context.getDocumentLoader({ identifier: config.handle });
    const owner = await context.getSignedKeyOwner({ documentLoader }).catch(() => null);
    const viewer = owner?.id?.href;
    // written in a members-only group: for the group and whoever it answers, not her followers
    if (post.to_group_private) return viewer != null && (viewer === post.to_group || viewer === post.reply_to_actor);
    return isFollower(viewer);
  });

/** Her yes to a post that quotes one of hers. Anyone may look it up: that is how other servers check a quote. */
federation.setObjectDispatcher(QuoteAuthorization, "/quotes/{id}", (context, { id }) => {
  const stamp = stampById(id);
  return (
    stamp &&
    new QuoteAuthorization({
      id: context.getObjectUri(QuoteAuthorization, { id }),
      attribution: context.getActorUri(config.handle),
      interactingObject: new URL(stamp.quotingUri),
      interactionTarget: context.getObjectUri(APObject, { id: stamp.postId }),
    })
  );
});

/* ------------------------------------------------------------------ *
 * Inbox: follows, accepts, and the reading model.
 * Activities of unregistered types are ignored by design.
 * ------------------------------------------------------------------ */

/**
 * Loaders for fetching remote actors and objects from the inbox, signed
 * with her key. Servers with "authorized fetch" (mastodon.social and many
 * others) answer unsigned requests with 401. A handler that threw on that
 * was retried until Fedify gave up, so their posts, likes and follows
 * never arrived.
 */
async function signed(context: FedifyContext<unknown>) {
  return { documentLoader: await context.getDocumentLoader({ identifier: config.handle }), contextLoader: context.contextLoader };
}

federation
  .setInboxListeners("/users/{identifier}/inbox", "/inbox")
  .on(Follow, async (context, follow) => {
    if (follow.id == null || follow.actorId == null || follow.objectId == null) return;
    // someone she blocked can't follow her (their server already knows: it got the Block)
    if (isBlocked(follow.actorId.href)) return;
    // joining one of her groups
    if (await onGroupFollow(context, follow)) return;
    const result = context.parseUri(follow.objectId);
    if (result?.type !== "actor" || result.identifier !== config.handle) return;
    const follower = await follow.getActor(await signed(context));
    if (follower == null) throw new Error("follower not found");
    const row = {
      actor_uri: follow.actorId.href,
      inbox_uri: follower.inboxId?.href ?? follow.actorId.href,
      shared_inbox: follower.endpoints?.sharedInbox?.href ?? null,
      follow_activity: follow.id.href,
    };
    const already = db.prepare("SELECT 1 FROM followers WHERE follower_uri = ?").get(row.actor_uri) != null;
    // who they are, for the Readers list and Activity
    const who = {
      handle: `@${follower.preferredUsername?.toString() ?? "?"}@${follow.actorId.host}`,
      name: follower.name?.toString() ?? null,
      avatar: await avatarFromActor(context, follower).catch(() => null),
    };
    // Approval on: a new follower waits for her. Someone who already follows
    // (their server lost state and asks again) is simply re-accepted.
    if (isLocked() && !already && !doorsOpen()) {
      recordFollowRequest({ ...row, ...who });
      revalidatePath("/activity");
      return;
    }
    await context.sendActivity(
      { identifier: result.identifier },
      follower,
      new Accept({
        id: new URL(`#accept/${follow.id.href}`, context.getActorUri(config.handle)),
        actor: follow.objectId,
        object: follow.id,
      }),
    );
    addFollower({ ...row, ...who });
    dropFollowRequest(row.actor_uri);
    // with the doors open they come by the hundred: in Activity, but not as news
    if (!already) recordNewFollower({ ...row, ...who }, doorsOpen());
    revalidatePath("/");
    revalidatePath("/activity");
  })
  .on(Accept, async (_context, accept) => {
    // Someone we follow accepted our Follow — flip pending -> accepted.
    if (accept.actorId == null) return;
    const actorUri = accept.actorId.href;
    // or the person she wants to quote said yes
    const quoting = answerQuote(accept.objectId?.href, actorUri, accept.resultId?.href ?? null);
    if (quoting) {
      revalidatePath("/");
      await sendQuoteAgain(quoting);
      return;
    }
    if (!markFollowingAccepted(actorUri)) return; // not someone she asked to follow
    revalidatePath("/following");
    // their earlier posts: servers only deliver new ones, so fetch the latest page.
    // A failure here must not make Fedify retry the Accept.
    try {
      const n = await backfillFollowed(actorUri);
      if (n > 0) revalidatePath("/");
    } catch (e) {
      console.error("[follow] backfill failed:", actorUri, e);
    }
  })
  .on(Reject, async (context, reject) => {
    // They declined her follow request (or removed her as a follower):
    // drop the row so it doesn't sit at "pending" forever.
    // Only the signed sender's own row can go, so this can't touch anyone else.
    if (reject.actorId == null) return;
    const quoting = answerQuote(reject.objectId?.href, reject.actorId.href, null);
    if (quoting) {
      revalidatePath("/");
      await sendQuoteAgain(quoting);
      return;
    }
    const row = db.prepare("SELECT follow_activity FROM following WHERE actor_uri = ?").get(reject.actorId.href) as
      | { follow_activity: string | null }
      | undefined;
    if (!row) return;
    // Is it about our Follow? Usually its object id is the Follow id we sent.
    // Otherwise check the embedded object's type. Fedify drops embedded
    // objects whose id is on another origin (our Follow lives on OUR origin,
    // the Reject on theirs), so trust it here; we only read its type.
    const aboutOurFollow =
      (row.follow_activity != null && reject.objectId?.href === row.follow_activity) ||
      (await reject.getObject({ ...(await signed(context)), crossOrigin: "trust" }).catch(() => null)) instanceof Follow;
    if (!aboutOurFollow) return;
    removeFollowing(reject.actorId.href);
    revalidatePath("/following");
    revalidatePath("/");
  })
  .on(QuoteRequest, async (context, request) => {
    // someone wants to quote a post of hers: yes for a public one, unless she blocked them
    if (request.id == null || request.actorId == null || request.objectId == null || request.instrumentId == null) return;
    const actor = await request.getActor(await signed(context));
    if (actor?.id == null) return;
    const post = getPost(localPostIdOf(request.objectId.href) ?? "");
    // people quote in their own posts, on their own server
    const theirs = sameServer(request.instrumentId.href, actor.id.href);
    const me = context.getActorUri(config.handle);
    const yes = post != null && quotable(post) && theirs && !isBlocked(actor.id.href);
    const answer = {
      actor: me,
      to: actor.id,
      object: new QuoteRequest({ id: request.id, actor: actor.id, object: request.objectId, instrument: request.instrumentId }),
    };
    if (!yes) {
      await context.sendActivity({ identifier: config.handle }, actor, new Reject({ ...answer, id: new URL(`#quote-answers/${randomUUID()}`, me) }));
      return;
    }
    const stamp = context.getObjectUri(QuoteAuthorization, { id: giveStamp(post.id, request.instrumentId.href, actor.id.href) });
    await context.sendActivity({ identifier: config.handle }, actor, new Accept({ ...answer, id: new URL(`#quote-answers/${randomUUID()}`, me), result: stamp }));
  })
  .on(Move, async (_context, move) => {
    // someone she follows has a new address. An account can only move itself.
    if (move.actorId == null || move.targetId == null || move.objectId?.href !== move.actorId.href) return;
    await handleMove(move.actorId.href, move.targetId.href);
  })
  .on(Create, async (context, create) => {
    if (create.actorId == null || isBlocked(create.actorId.href)) return;
    const actor = await create.getActor(await signed(context));
    const object = await create.getObject(await signed(context));
    if (object == null) return;
    const objectJson = JSON.stringify(await object.toJsonLd());
    // people post their own words, from their own server
    if (!bylineHolds(objectJson, object.id?.href, create.actorId.href)) return;
    // a post into one of her groups. If it isn't also for her (addressed to
    // her, or by someone she follows), it stays out of her own feed.
    if (await onGroupCreate(context, create, object, actor)) {
      const me = context.getActorUri(config.handle).href;
      const forHer =
        [...create.toIds, ...create.ccIds, ...object.toIds, ...object.ccIds].some((u) => u.href === me) ||
        db.prepare("SELECT 1 FROM following WHERE actor_uri = ? AND state = 'accepted'").get(create.actorId.href) != null;
      if (!forHer) return;
    }
    const content = object.content?.toString();
    // read from the JSON, not Fedify's accessors: those dropped the media
    // type, so every clip and GIF was stored (and shown) as a broken photo
    // a followers-only essay from another Publik: its pictures are in the text
    const essay = essayNoteOfJson(objectJson);
    const media = essay ? [] : mediaFromJson(objectJson);
    const myUri = context.getActorUri(config.handle).href;
    const allAddressing = [
      ...(create.toIds ?? []).map(String),
      ...(create.ccIds ?? []).map(String),
      ...(object.toIds ?? []).map(String),
      ...(object.ccIds ?? []).map(String),
    ];
    const addressed = allAddressing.includes(myUri);
    // a direct message: addressed to her, with no public or follower audience,
    // and not written in a group she's in
    const direct =
      isDirectMessage({
        recipient: myUri,
        addressing: allAddressing,
        senderFollowers: actor?.followersId?.href ?? null,
      }) && !isSentToGroup(allAddressing, create.actorId.href);
    const inReplyTo = object.replyTargetId;
    upsertInboxItem({
      activityType: "Create",
      activityId: create.id?.href,
      actorUri: create.actorId.href,
      actorName: actor?.name?.toString(),
      actorAvatar: actor ? await avatarFromActor(context, actor) : null,
      actorHandle:
        actor?.id == null
          ? undefined
          : `@${actor.preferredUsername?.toString() ?? "unknown"}@${new URL(actor.id.href).host}`,
      objectUri: object.id?.href,
      kind: kindForMedia(
        media,
        deriveKind({ types: essay || object instanceof Article ? ["Article"] : [], hasMedia: media.length > 0, summary: object.summary != null }),
      ),
      summary: essay ? essay.summary : (object.summary?.toString() ?? null),
      content: essay ? essay.html : (content ?? null),
      media,
      inReplyTo: inReplyTo?.href ?? null,
      isMention: addressed === true,
      direct: direct,
      occurredAt: object.published?.toString() ?? null,
      objectJson,
    });
    if (direct) keepIfKnown(create.actorId.href);
    revalidatePath("/following");
    revalidatePath("/inbox");

    // Threading: unknown parent of an arriving reply -> fetch it once.
    if (inReplyTo?.href) {
      await backfillParent(context, inReplyTo.href);
    }
  })
  .on(Announce, async (context, announce) => {
    if (announce.actorId == null || isBlocked(announce.actorId.href)) return;
    // a group passing on someone's whole activity (for forum apps): the plain
    // boost of the same post arrives too, so this one adds nothing. Judged on
    // what was sent: fetching an embedded activity from another server by its
    // id (as Fedify does) brings back the post itself.
    const sent = (await announce.toJsonLd()) as { object?: { type?: unknown } | string };
    const sentType = typeof sent.object === "object" ? String(sent.object?.type ?? "") : "";
    if (/^(as:)?(Create|Update|Delete)$/.test(sentType)) return;
    const actor = await announce.getActor(await signed(context));
    const boosted = await announce.getObject(await signed(context));
    if (boosted instanceof Create || boosted instanceof Update || boosted instanceof Delete) return;
    const boostedJson = boosted != null ? JSON.stringify(await boosted.toJsonLd()) : null;
    // a repost can't put words in the mouth of someone on another server
    if (boostedJson != null && !bylineHolds(boostedJson, boosted?.id?.href)) return;
    upsertInboxItem({
      activityType: "Announce",
      activityId: announce.id?.href,
      actorUri: announce.actorId.href,
      actorName: actor?.name?.toString(),
      actorHandle:
        actor?.id == null
          ? undefined
          : `@${actor.preferredUsername?.toString() ?? "unknown"}@${new URL(actor.id.href).host}`,
      objectUri: boosted?.id?.href ?? announce.objectId?.href ?? null,
      // a boost of her own post is Activity (lib/activity); other boosts are stream
      direct: false,
      // any kind of post: a Pixelfed photo or a Peertube video has its words here too
      content: boosted?.content?.toString() ?? null, // recordInbox strips
      objectJson: boostedJson,
    });
    // a repost carries the post, not its writer's profile: look up their picture now
    const writer = boosted?.attributionId?.href;
    if (writer) await fetchActorCards([writer]).catch(() => 0);
    revalidatePath("/inbox");
  })
  .on(Update, async (context, update) => {
    // Content edits overwrite the stored copy of the same object.
    const object = await update.getObject(await signed(context));
    if (object == null || update.actorId == null || isBlocked(update.actorId.href)) return;
    // a group she joined changed who can read it (members only or anyone)
    if (object instanceof Group && object.id?.href === update.actorId.href) {
      noteGroupPrivacy(object.id.href, groupIsMembersOnly(object));
      return;
    }
    const objectJson = JSON.stringify(await object.toJsonLd());
    if (!bylineHolds(objectJson, object.id?.href, update.actorId.href)) return;
    // an edit of a post shared in one of her groups refreshes the group page
    await onGroupUpdate(context, update, object, update.actorId.href);
    // notes and articles; anything else we never stored
    if (!(object instanceof Note || object instanceof Article)) return;
    // an edit of a private message she has deleted must not bring it back
    // (as a new item it would even land among the posts)
    if (
      object.id != null &&
      isDirectMessage({ recipient: context.getActorUri(config.handle).href, addressing: [...object.toIds, ...object.ccIds].map(String) }) &&
      findInboxByObjectUri(object.id.href) == null
    ) {
      return;
    }
    const content = object.content?.toString();
    // an edit replaces the whole stored copy, attachments included: without
    // them an edited photo post lost its pictures (and became a "note")
    // a followers-only essay from another Publik: its pictures are in the text
    const essay = essayNoteOfJson(objectJson);
    const media = essay ? [] : mediaFromJson(objectJson);
    upsertInboxItem({
      activityType: "Create",
      actorUri: update.actorId.href,
      objectUri: object.id?.href,
      kind: kindForMedia(
        media,
        deriveKind({ types: essay || object instanceof Article ? ["Article"] : [], hasMedia: media.length > 0, summary: object.summary != null }),
      ),
      summary: essay ? essay.summary : (object.summary?.toString() ?? null),
      content: essay ? essay.html : (content ?? null),
      media,
      occurredAt: object.published?.toString() ?? null,
      objectJson,
    });
    revalidatePath("/following");
  })
  .on(Like, async (context, like) => {
    // Only likes of HER posts are kept — they are Activity, nothing else reads them.
    if (like.actorId == null || like.objectId == null || isBlocked(like.actorId.href)) return;
    if (localPostIdOf(like.objectId.href) == null) return;
    const actor = await like.getActor(await signed(context));
    upsertInboxItem({
      activityType: "Like",
      activityId: like.id?.href,
      actorUri: like.actorId.href,
      actorName: actor?.name?.toString(),
      actorAvatar: actor ? await avatarFromActor(context, actor) : null,
      actorHandle:
        actor?.id == null
          ? undefined
          : `@${actor.preferredUsername?.toString() ?? "unknown"}@${new URL(actor.id.href).host}`,
      objectUri: like.objectId.href,
      occurredAt: like.published?.toString() ?? new Date().toISOString(),
    });
    revalidatePath("/");
    revalidatePath("/activity");
  })
  .on(Undo, async (context, undo) => {
    if (undo.actorId == null) return;
    const actorUri = undo.actorId.href;
    // Mastodon embeds the undone activity; if it only names it, fall back to its id.
    const undone = await undo.getObject(await signed(context)).catch(() => null);
    // nobody can undo someone else's activity
    const ownedBy = (a: { actorId: URL | null }) => a.actorId == null || a.actorId.href === actorUri;
    if (undone instanceof Follow) {
      if (!ownedBy(undone)) return;
      // leaving one of her groups is not unfollowing her
      if (onGroupUnfollow(context, actorUri, undone.objectId?.href)) return;
      // an unfollow (or a withdrawn request): stop delivering to them
      db.prepare("DELETE FROM followers WHERE follower_uri = ?").run(actorUri);
      forgetNewFollower(actorUri);
      dropFollowRequest(actorUri);
      revalidatePath("/activity");
      revalidatePath("/");
      return;
    }
    const activityId = undone?.id?.href ?? undo.objectId?.href ?? null;
    if (undone instanceof Like || undone instanceof Announce) {
      if (!ownedBy(undone)) return;
      removeUndone({
        activityType: undone instanceof Like ? "Like" : "Announce",
        actorUri,
        activityId,
        objectUri: undone.objectId?.href ?? null,
      });
    } else if (activityId != null) {
      // leaving a group, named only by the Follow's id
      const left = removeMemberByFollow(actorUri, activityId);
      if (left) {
        revalidatePath(`/groups/${left}`);
        return;
      }
      // undone activity couldn't be resolved: try both kinds by id, scoped to this actor
      removeUndone({ activityType: "Like", actorUri, activityId });
      removeUndone({ activityType: "Announce", actorUri, activityId });
    }
    revalidatePath("/");
    revalidatePath("/activity");
  })
  .on(Delete, async (context, del) => {
    const uri = del.objectId ?? (await del.getObject())?.id;
    if (uri == null || del.actorId == null) return;
    // an account deleting itself leaves every group it was in
    if (uri.href === del.actorId.href) for (const g of removeGoneMember(uri.href)) revalidatePath(`/groups/${g}`);
    await onGroupDelete(context, uri.href, del.actorId.href);
    deleteInboxItem(uri.href, del.actorId.href);
    // and the cached copy their profile page shows
    removeGone(uri.href, del.actorId.href);
    // a yes they took back, or a post of theirs that someone quotes
    for (const id of quoteGone(uri.href, del.actorId.href)) await sendQuoteAgain(id);
    // a story they deleted: drop the copy kept for the story row
    deleteRemoteStory(uri.href, del.actorId.href);
    revalidatePath("/");
    revalidatePath("/following");
    revalidatePath("/inbox");
  });

// a member's inbox that answers "gone": stop sending them a group's posts.
// 410 means gone for everyone at that inbox; a 404 only counts when it is
// the person's own inbox, not their server's shared one.
federation.setOutboxPermanentFailureHandler((_context, { reason, statusCode, inbox, actorIds }) => {
  if (reason !== "http") return;
  for (const id of actorIds) {
    const left = statusCode === 410 ? removeGoneMember(id.href) : removeGoneMember(id.href, inbox.href);
    for (const g of left) console.log(`[groups] ${id.href} is gone (${statusCode}); removed from ${g}`);
  }
});

export default federation;

/**
 * The real sender for lib/follow-requests: Accept or Reject naming their
 * original Follow, delivered to the requester's inbox.
 */
export function followReplyDeps(): FollowReplyDeps {
  const ctx = federation.createContext(new Request(config.origin + "/"), undefined);
  const me = ctx.getActorUri(config.handle);
  return {
    reply: async (kind, req) => {
      const follow = new Follow({ id: new URL(req.follow_activity), actor: new URL(req.actor_uri), object: me });
      const Activity = kind === "accept" ? Accept : Reject;
      await ctx.sendActivity(
        { identifier: config.handle },
        {
          id: new URL(req.actor_uri),
          inboxId: new URL(req.inbox_uri),
          endpoints: req.shared_inbox ? { sharedInbox: new URL(req.shared_inbox) } : null,
        },
        new Activity({ id: new URL(`#${kind}/${req.follow_activity}`, me), actor: me, object: follow }),
      );
    },
  };
}
