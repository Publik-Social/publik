/** The sections of a page (Essays, Podcast, Photos…): which ones show, and their tabs. */
import { hasEvents } from "@/lib/events/events";
import { groupsOn, listGroups } from "@/lib/groups";
import { podcastOn } from "@/lib/podcast";

/** The sections of her page, in this order. Podcast and Groups are features she turns on (lib/features). */
const SECTIONS: { kind: string; label: string }[] = [
  { kind: "article", label: "Essays" },
  { kind: "episode", label: "Podcast" },
  { kind: "events", label: "Events" },
  { kind: "groups", label: "Groups" },
  { kind: "photo", label: "Photos" },
  { kind: "reel", label: "Reels" },
  { kind: "video", label: "Video" },
  { kind: "note", label: "Notes" },
];

/**
 * The section tabs: only what there is something under, and every tab opens
 * on the page itself (`base` is "/" or "/profile"). The podcast shows to
 * visitors from its first public episode; she sees it from when it's set up.
 */
export function formatTabs(active: string, base: string, counts: Record<string, number>, owner = false) {
  const there = SECTIONS.filter((s) => featureShows(s.kind, counts, owner) ?? (counts[s.kind] ?? 0) > 0);
  return sectionTabs(active, there.map((s) => s.kind), base, (k) => `${base}?kind=${k}`);
}

/** The tabs for the sections that have something, in the page's order. None when there is only Everything. */
export function sectionTabs(active: string, there: string[], all: string, hrefOf: (kind: string) => string, labels: Record<string, string> = {}) {
  // when someone only posts one kind of thing, its tab would repeat Everything
  const posts = there.filter((k) => k !== "groups" && k !== "episode" && k !== "events");
  const same = posts.length === 1 && !there.includes("episode") ? posts[0] : null;
  const shown = SECTIONS.filter((s) => s.kind === active || (there.includes(s.kind) && s.kind !== same));
  if (shown.length === 0) return [];
  return [
    { href: all, label: "Everything", active: active === "all" },
    ...shown.map((s) => ({ href: hrefOf(s.kind), label: labels[s.kind] ?? s.label, active: s.kind === active })),
  ];
}

/** Whether Podcast, Events or Groups can open here; otherwise the address falls back to Everything. */
export function sectionFor(kind: string | undefined, counts: Record<string, number>, owner = false): string {
  // links from before reels had a tab of their own
  if (kind === "video" && !counts.video && counts.reel) return "reel";
  if (!kind || !SECTIONS.some((s) => s.kind === kind)) return "all";
  return featureShows(kind, counts, owner) === false ? "all" : kind;
}

/** For the sections she turns on: whether they show. Null for the ones that only depend on posts. */
function featureShows(kind: string, counts: Record<string, number>, owner: boolean): boolean | null {
  if (kind === "events") return hasEvents({ visitor: !owner });
  if (kind === "episode") return podcastOn() && (owner || (counts.episode ?? 0) > 0);
  // she always has the tab: her groups, the groups she's in on other servers, and joining one
  if (kind === "groups") return owner || (groupsOn() && listGroups().length > 0);
  return null;
}

/** The sections of her own page, for the app: the same ones as her tabs, Everything left out, and events, which it can't show yet. */
export function ownSections(counts: Record<string, number>): string[] {
  return formatTabs("all", "", counts, true)
    .filter((t) => !t.active)
    .map((t) => t.href.slice("?kind=".length))
    .filter((kind) => kind !== "events");
}
