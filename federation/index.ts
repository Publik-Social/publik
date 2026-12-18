/**
 * Publik's federation (brief §6): one actor on one domain, engine = Fedify.
 * KV + actor keys live in SQLite; deliveries go through the in-process
 * queue until a real deployment calls for a persistent one.
 */
import {
  createFederation,
  generateCryptoKeyPair,
} from "@fedify/fedify";
import { SqliteKvStore } from "@fedify/sqlite";
import {
  Accept,
  Endpoints,
  Follow,
  Image,
  Note,
  Person,
  Undo,
} from "@fedify/vocab";
import { revalidatePath } from "next/cache";
import { db } from "@/db/client";
import { config } from "@/lib/config";
import { getPost } from "@/lib/posts";

export const federation = createFederation({
  kv: new SqliteKvStore(db),
});

/* ------------------------------------------------------------------ *
 * Single actor: one handle on one custom domain (brief principle 2).
 * ------------------------------------------------------------------ */

federation
  .setActorDispatcher("/users/{identifier}", async (context, identifier) => {
    if (identifier !== config.handle) return null; // 404 for anyone else
    const keyPairs = await context.getActorKeyPairs(identifier);
    return new Person({
      id: context.getActorUri(identifier),
      name: "Anna Loverus",
      summary: "Calm home on my own domain — notes, photos, essays at loverus.se.",
      preferredUsername: identifier,
      url: new URL("/", context.url),
      inbox: context.getInboxUri(identifier),
      outbox: context.getOutboxUri(identifier),
      // followers collection dispatcher comes with milestone 2 —
      // Mastodon only probes it after a successful follow.
      endpoints: new Endpoints({ sharedInbox: context.getInboxUri() }),
      publicKey: keyPairs[0].cryptographicKey,
    });
  })
  /**
   * Persist actor keys across restarts — otherwise every reboot orphans
   * signatures for every follower (brief §6: keys kept cleanly separable).
   */
  .setKeyPairsDispatcher(async (_context, identifier) => {
  if (identifier !== config.handle) return [];
  const rows = db
    .prepare("SELECT idx, private_jwk, public_jwk FROM actor_keys WHERE identifier = ? ORDER BY idx")
    .all(identifier) as { idx: number; private_jwk: string; public_jwk: string }[];
  if (rows.length > 0) {
    const pairs: CryptoKeyPair[] = [];
    for (const row of rows) {
      const privateKey = await crypto.subtle.importKey(
        "jwk",
        JSON.parse(row.private_jwk),
        { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
        true,
        ["sign"],
      ).catch(() => null);
      const publicKey = await crypto.subtle.importKey(
        "jwk",
        JSON.parse(row.public_jwk),
        { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
        true,
        ["verify"],
      ).catch(() => null);
      if (privateKey && publicKey) pairs.push({ privateKey, publicKey });
    }
    if (pairs.length > 0) return pairs;
    // Stored JWKs did not re-import (e.g. key type change) — start fresh in dev.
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
 * Outbox: registered so actor/outbox URIs resolve; real Create
 * deliveries are milestone 2.
 * ------------------------------------------------------------------ */

federation.setOutboxDispatcher("/users/{identifier}/outbox", async (_context, identifier) => {
  if (identifier !== config.handle) return null;
  return { items: [] };
});

/* ------------------------------------------------------------------ *
 * Canonical store -> ActivityPub mapping (brief §5).
 * Spike covers Note-shaped kinds (note, photo); Article follows in
 * milestone 2, stories stay local-first, video when sizes are capped.
 * ------------------------------------------------------------------ */

federation.setObjectDispatcher(Note, "/posts/{id}", async (context, { id }) => {
  const post = await getPost(id);
  if (!post || (post.kind !== "note" && post.kind !== "photo")) return null;
  const attachments = post.media.map(
    (m) =>
      new Image({
        url: new URL(m.path),
        mediaType: m.mime.includes("/") ? m.mime : undefined,
        name: m.alt_text ?? undefined,
      }),
  );
  return new Note({
    id: context.getObjectUri(Note, { id }),
    content: post.body,
    published: post.published_at ? Temporal.Instant.from(post.published_at) : Temporal.Now.instant(),
    attachments,
  });
});

/* ------------------------------------------------------------------ *
 * Inbox: follow / unfollow, persisted so remote follows survive restart.
 * ------------------------------------------------------------------ */

federation
  .setInboxListeners("/users/{identifier}/inbox", "/inbox")
  .on(Follow, async (context, follow) => {
    if (follow.id == null || follow.actorId == null || follow.objectId == null) return;
    const result = context.parseUri(follow.objectId);
    if (result?.type !== "actor" || result.identifier !== config.handle) return;
    const follower = await follow.getActor(context);
    if (follower == null) throw new Error("follower not found");
    await context.sendActivity(
      { identifier: result.identifier },
      follower,
      new Accept({
        id: new URL(`#accept/${follow.id.href}`, context.getActorUri(config.handle)),
        actor: follow.objectId,
        object: follow.id,
      }),
    );
    db.prepare("INSERT OR REPLACE INTO followers (follower_uri, follow_activity) VALUES (?, ?)").run(
      follow.actorId.href,
      follow.id.href,
    );
    revalidatePath("/");
  })
  .on(Undo, async (context, undo) => {
    const activity = await undo.getObject(context);
    if (activity instanceof Follow && undo.actorId != null) {
      db.prepare("DELETE FROM followers WHERE follower_uri = ?").run(undo.actorId.href);
      revalidatePath("/");
    }
  });

export default federation;
