/**
 * The pages whose visits are counted when she has connected Plausible
 * (lib/plausible.ts). A list of what is counted, not of what isn't: a new
 * page, or one with somebody's private link in its address (/support/read/…,
 * /email/confirm), stays out until it's added here.
 */
const COUNTED = [
  /^\/$/,
  /^\/(a|posts|groups|packs|podcast)\/[^/]+$/,
  // not a guest's own page (/events/{event}/{guest}), nor an event for invited people: that address has a _ in it
  /^\/events\/[a-z0-9-]+$/,
  /^\/groups\/[^/]+\/issues\/[^/]+$/,
  /^\/(follow|packs|podcast|support)$/,
];

export const countedPath = (path: string): boolean => COUNTED.some((page) => page.test(path));
