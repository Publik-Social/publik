/** Query + insert helpers over the canonical store. UI and federation both read through these. */
import { db, newId } from "@/db/client";

export type Kind = "note" | "photo" | "article" | "video" | "story";

export const KINDS: { kind: Kind; label: string }[] = [
  { kind: "note", label: "Notes" },
  { kind: "photo", label: "Photos" },
  { kind: "article", label: "Articles" },
  { kind: "video", label: "Videos" },
  { kind: "story", label: "Stories" },
];

/** Tab rows: stories are rings above the tabs, never a tab (decision 2026-12-18). */
export const TAB_KINDS = KINDS.filter(({ kind }) => kind !== "story");

export type MediaRow = {
  id: string;
  position: number;
  media_type: string;
  mime: string;
  path: string;
  alt_text: string | null;
};

export type Post = {
  id: string;
  kind: Kind;
  title: string | null;
  body: string;
  url: string | null;
  published_at: string | null;
  expires_at: string | null;
  created_at: string;
  media: MediaRow[];
};

const STORY_VISIBLE = "kind = 'story' AND (expires_at IS NULL OR expires_at > strftime('%Y-%m-%dT%H:%M:%SZ','now'))";

export function listPosts(kind?: string): Post[] {
  let where: string;
  const params: string[] = [];
  if (kind && kind !== "all") {
    if (kind === "story") {
      where = STORY_VISIBLE;
    } else {
      where = "kind = ?";
      params.push(kind);
    }
  } else {
    // "All" (and the default archive) hides stories — they live in the strip
    // above, the way ephemerals should: opened as rings, not read as feed items
    where = "kind != 'story'";
  }
  const rows = db
    .prepare(
      `SELECT p.* FROM posts p WHERE ${where}
       ORDER BY COALESCE(p.published_at, p.created_at) DESC`,
    )
    .all(...params) as Record<string, unknown>[];
  return rows.map(withMedia);
}

export function getPost(id: string): Post | null {
  const row = db.prepare("SELECT * FROM posts WHERE id = ?").get(id) as Record<string, unknown> | undefined;
  return row ? withMedia(row) : null;
}

function withMedia(row: Record<string, unknown>): Post {
  const media = db
    .prepare("SELECT id, position, media_type, mime, path, alt_text FROM media WHERE post_id = ? ORDER BY position")
    .all(row.id as string) as unknown as MediaRow[];
  // node:sqlite rows have null prototypes — rebuild as plain literals so they
  // can cross the Server -> Client Component boundary.
  return {
    id: String(row.id),
    kind: row.kind as Post["kind"],
    title: (row.title as string | null) ?? null,
    body: String(row.body ?? ""),
    url: (row.url as string | null) ?? null,
    published_at: (row.published_at as string | null) ?? null,
    expires_at: (row.expires_at as string | null) ?? null,
    created_at: String(row.created_at ?? ""),
    media: media.map((m) => ({
      id: String(m.id),
      position: Number(m.position),
      media_type: String(m.media_type),
      mime: String(m.mime),
      path: String(m.path),
      alt_text: (m.alt_text as string | null) ?? null,
    })),
  };
}

export type NewMediaRef = { id: string; alt_text?: string };

export type NewPost = {
  kind: Kind;
  title?: string;
  url?: string;
  body: string;
  media?: NewMediaRef[];
};

export function createPost(input: NewPost, publish = true): string {
  const id = newId();
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO posts (id, kind, title, body, url, published_at, expires_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    id,
    input.kind,
    input.title ?? null,
    input.body,
    input.url ?? null,
    publish ? now : null,
    input.kind === "story" ? new Date(Date.now() + 24 * 3600_000).toISOString() : null,
  );
  // Attach previously uploaded media by id (uploaded before the post existed).
  for (const [i, m] of (input.media ?? []).entries()) {
    db.prepare(
      "UPDATE media SET post_id = ?, position = ?, alt_text = COALESCE(?, alt_text) WHERE id = ? AND post_id IS NULL",
    ).run(id, i + 1, m.alt_text ?? null, m.id);
  }
  return id;
}

export function countPosts(): number {
  return (db.prepare("SELECT COUNT(*) AS n FROM posts").get() as { n: number }).n;
}
