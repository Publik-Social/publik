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

const EXPIRED_STORY = "kind = 'story' AND expires_at <= strftime('%Y-%m-%dT%H:%M:%SZ','now')";

/** Clock for render-time "3h ago" labels — kept here so components stay pure. */
export const requestNow = (): number => Date.now();

export function listPosts(kind?: string): Post[] {
  let where: string;
  const params: string[] = [];
  if (kind && kind !== "all") {
    if (kind === "story") {
      where = "kind = 'story' AND (expires_at IS NULL OR expires_at > strftime('%Y-%m-%dT%H:%M:%SZ','now'))";
    } else {
      where = "kind = ?";
      params.push(kind);
    }
  } else {
    // "All" hides expired stories but keeps unexpired ones (brief §4 Stories strip)
    where = `NOT (${EXPIRED_STORY})`;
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
  return { ...(row as unknown as Post), media };
}

export type NewPost = {
  kind: Kind;
  title?: string;
  url?: string;
  body: string;
  media?: { path: string; mime?: string; alt_text?: string; media_type?: string }[];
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
  for (const [i, m] of (input.media ?? []).entries()) {
    db.prepare(
      `INSERT INTO media (id, post_id, position, media_type, mime, path, alt_text)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    ).run(newId(), id, i + 1, m.media_type ?? "image", m.mime ?? "image/*", m.path, m.alt_text ?? null);
  }
  return id;
}

export function countPosts(): number {
  return (db.prepare("SELECT COUNT(*) AS n FROM posts").get() as { n: number }).n;
}
