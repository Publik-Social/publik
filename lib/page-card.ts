/**
 * What a Publik page has beyond posts, for other Publiks that show it: the
 * line above the name, the podcast, the groups, and the newest posts of each
 * kind. Served at /api/page. It holds only what a visitor sees on the page
 * itself. The posts are addresses: whoever asks fetches each one like any
 * other post, so a byline can't be made up here.
 */
import { config } from "@/lib/config";
import { groupCover, groupHandle, groupsOn, isFromHost, isMembersOnly, listGroups, listReplies, listThreads } from "@/lib/groups";
import { safeUrl } from "@/lib/people-href";
import { feedUrl, getShow, listEpisodes, origin, podcastOn } from "@/lib/podcast";
import { newestIds } from "@/lib/posts";
import { getProfile } from "@/lib/profile";
import { stripHtml } from "@/lib/text";

/** how many of each kind: a photo grid is three across. Reels are last: an older Publik reads fewer, and drops the end. */
const NEWEST = { article: 6, episode: 5, photo: 9, video: 6, reel: 8 } as const;
type NewestKind = keyof typeof NEWEST;
const KINDS = Object.keys(NEWEST) as NewestKind[];
const MAX_GROUPS_SHOWN = 6;
const MAX_LATEST = 3;

export type GroupCard = {
  uri: string;
  name: string;
  summary: string;
  handle: string;
  /** the group's page on their site */
  url: string;
  /** their photo; the lettered cover stands in without one */
  cover: string | null;
  latest: { id: string; from: string; title: string | null; text: string | null; at: string; replied: string[] }[];
};

export type PodcastCard = { title: string; about: string; cover: string; feed: string; url: string; episodes: number };

export type PageCard = {
  tagline: string;
  newest: string[];
  podcast: PodcastCard | null;
  groups: GroupCard[];
};

const firstWord = (name: string | null | undefined) => (name ?? "").trim().split(/\s+/)[0] ?? "";

/** `name` and `picture` are for publik.social, which shows who invited someone to sign up. */
export function buildPageCard(): PageCard & { name: string; picture: string | null } {
  const at = (path: string) => new URL(path, origin() + "/").href;
  const profile = getProfile();
  const host = firstWord(profile.name) || config.displayHandle;
  const show = podcastOn() ? getShow() : null;
  const episodes = show ? listEpisodes({ publicOnly: true }).length : 0;
  return {
    name: profile.name,
    picture: profile.avatarUrl ? at(profile.avatarUrl) : null,
    tagline: profile.tagline ?? "",
    newest: KINDS.filter((k) => k !== "episode" || episodes > 0).flatMap((k) =>
      newestIds(k, NEWEST[k]).map((id) => at(`/posts/${id}`)),
    ),
    podcast:
      show && episodes > 0
        ? { title: show.title, about: show.about, cover: at(`/api/media/${show.coverId}`), feed: feedUrl(), url: at("/podcast"), episodes }
        : null,
    groups: groupsOn()
      ? listGroups()
          .slice(0, MAX_GROUPS_SHOWN)
          .map((g) => {
            // the host's own posts first, as on the page; anyone can read this
            // card, so a members-only group shows no conversations here either
            const threads = isMembersOnly(g) ? [] : listThreads(g.id);
            const cover = groupCover(g);
            const latest = [...threads.filter(isFromHost), ...threads.filter((t) => !isFromHost(t))].slice(0, MAX_LATEST);
            return {
              uri: at(`/users/${g.id}`),
              name: g.name,
              summary: g.summary,
              handle: groupHandle(g.id),
              url: at(`/groups/${g.id}`),
              cover: cover ? at(cover.url) : null,
              latest: latest.map((t) => ({
                id: t.id,
                from: isFromHost(t) ? host : firstWord(t.actor_name || t.actor_handle) || "a member",
                title: t.title,
                text: t.content?.slice(0, 600) ?? null,
                at: t.published_at,
                replied: t.replies > 0 ? [...new Set(listReplies(g.id, t.object_uri).map((r) => firstWord(r.actor_name || r.actor_handle) || "Someone"))].slice(0, 20) : [],
              })),
            };
          })
      : [],
  };
}

/* ---------- reading someone else's: nothing in it is trusted ---------- */

type Json = Record<string, unknown>;
const isObj = (v: unknown): v is Json => typeof v === "object" && v !== null && !Array.isArray(v);
const words = (v: unknown, max: number): string => (typeof v === "string" ? stripHtml(v).trim().slice(0, max) : "");
const list = (v: unknown, max: number): unknown[] => (Array.isArray(v) ? v.slice(0, max) : []);

/** The card, with every address on their own site, or null when it isn't one. */
export function readPageCard(raw: unknown, site: string): PageCard | null {
  if (!isObj(raw) || !Array.isArray(raw.newest)) return null;
  const own = (v: unknown): string | null => {
    const url = safeUrl(v);
    return url && new URL(url).origin === site ? url : null;
  };
  const p = isObj(raw.podcast) ? raw.podcast : null;
  const podcast =
    p && words(p.title, 100) && own(p.cover) && own(p.feed) && own(p.url)
      ? {
          title: words(p.title, 100),
          about: words(p.about, 2000),
          cover: own(p.cover)!,
          feed: own(p.feed)!,
          url: own(p.url)!,
          episodes: typeof p.episodes === "number" && p.episodes > 0 ? Math.floor(p.episodes) : 0,
        }
      : null;
  return {
    tagline: words(raw.tagline, 80),
    newest: list(raw.newest, KINDS.reduce((n, k) => n + NEWEST[k], 0)).flatMap((u) => own(u) ?? []),
    podcast,
    groups: list(raw.groups, MAX_GROUPS_SHOWN).flatMap((g) => {
      if (!isObj(g) || !words(g.name, 60) || !own(g.uri) || !own(g.url)) return [];
      return [
        {
          uri: own(g.uri)!,
          name: words(g.name, 60),
          summary: words(g.summary, 500),
          handle: words(g.handle, 200),
          url: own(g.url)!,
          cover: own(g.cover),
          latest: list(g.latest, MAX_LATEST).flatMap((t) =>
            isObj(t) && typeof t.at === "string" && !Number.isNaN(Date.parse(t.at))
              ? [
                  {
                    id: words(t.id, 60),
                    from: words(t.from, 60) || "a member",
                    title: words(t.title, 200) || null,
                    text: words(t.text, 600) || null,
                    at: t.at,
                    replied: list(t.replied, 20).flatMap((n) => words(n, 60) || []),
                  },
                ]
              : [],
          ),
        },
      ];
    }),
  };
}
