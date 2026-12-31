/**
 * Which essay brought each new reader, and who stayed. All that's kept is the
 * page somebody signed up on: no visits, and nothing about where they were
 * before. Lists she brings, and people from before this, aren't counted.
 */
import { db } from "@/db/client";
import { getArticleBySlug } from "@/lib/articles";

/** What to keep about the page they signed up on: an essay's id, or "page" for anywhere else. */
export function cameFrom(path: unknown): string | null {
  if (typeof path !== "string" || path.length > 500) return null;
  const slug = /^\/a\/([^/]+)$/.exec(path)?.[1];
  if (!slug) return "page";
  try {
    return getArticleBySlug(decodeURIComponent(slug))?.id ?? "page";
  } catch {
    return "page";
  }
}

export type Brought = {
  id: string;
  title: string;
  href: string | null;
  /** confirmed, whether or not they left again */
  came: number;
  /** on the list today */
  here: number;
  /** came more than three months ago */
  early: number;
  /** and were still here three months later */
  stayed: number;
};

const THREE_MONTHS = "-3 months";

/** Every essay somebody signed up on, the one that brought most first; everywhere else last. */
export function whoBrought(): Brought[] {
  const early = `datetime(r.confirmed_at) <= datetime('now', '${THREE_MONTHS}')`;
  const rows = db
    .prepare(
      `SELECT CASE WHEN p.id IS NULL AND r.came_from <> 'page' THEN 'gone' ELSE r.came_from END AS source, p.title, p.slug,
         COUNT(*) AS came,
         SUM(r.state = 'confirmed') AS here,
         SUM(${early}) AS early,
         SUM(${early} AND (r.state = 'confirmed' OR datetime(r.left_at) > datetime(r.confirmed_at, '+3 months'))) AS stayed
       FROM email_readers r LEFT JOIN posts p ON p.id = r.came_from
       WHERE r.came_from IS NOT NULL AND r.confirmed_at IS NOT NULL
       GROUP BY source ORDER BY source IN ('page', 'gone'), came DESC, here DESC`,
    )
    .all() as { source: string; title: string | null; slug: string | null; came: number; here: number; early: number; stayed: number }[];
  return rows.map(({ slug, source, ...r }) => ({
    id: source,
    ...r,
    title: source === "page" ? "Your other pages" : source === "gone" ? "Deleted essays" : (r.title ?? "This week"),
    href: slug ? `/a/${slug}` : null,
  }));
}
