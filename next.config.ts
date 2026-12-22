import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { NextConfig } from "next";

/**
 * This build's name (written by scripts/deployment-id.mjs before `next
 * build`). With it, a page left open across an update reloads itself
 * instead of calling server actions the new build no longer has.
 */
const deploymentId = (() => {
  try {
    return readFileSync(join(process.cwd(), ".deployment-id"), "utf8").trim() || undefined;
  } catch {
    return undefined;
  }
})();

/** a request from a fediverse server, not a browser */
const federationAccept = {
  type: "header" as const,
  key: "accept",
  value: ".*application\\/((activity|ld)\\+json).*",
};

const nextConfig: NextConfig = {
  deploymentId,
  /**
   * Other apps guess where a profile lives: Mastodon's /@name, or the actor
   * id /users/name. A Publik site's profile is its home page, so browsers
   * asking for either land there instead of a 404. Servers asking for the
   * actor document (Accept: activity+json) still get it.
   */
  async redirects() {
    return [
      { source: "/@:name", destination: "/", permanent: false },
      { source: "/users/:name", missing: [federationAccept], destination: "/", permanent: false },
      // where Settings and the owner's tools were until 2026-12-22. Parameters
      // come along; publik.social links to /settings/community, emails to the others
      { source: "/settings/podcast", destination: "/manage/podcast", permanent: false },
      { source: "/settings/email", destination: "/manage/email", permanent: false },
      { source: "/settings/support", destination: "/manage/support", permanent: false },
      { source: "/settings/community", destination: "/settings/features#community", permanent: false },
      { source: "/podcast/replies", destination: "/manage/podcast/replies", permanent: false },
      { source: "/groups", destination: "/?kind=groups", permanent: false },
      { source: "/groups/:id/manage", destination: "/manage/groups/:id", permanent: false },
    ];
  },
  /** an episode's sound, under a name that ends in .mp3 or .m4a (pages/api/episode-audio) */
  async rewrites() {
    return [{ source: "/podcast/audio/:file", destination: "/api/episode-audio/:file" }];
  },
  webpack: (config) => {
    config.resolve.fallback = {
      ...config.resolve.fallback,
      "rdf-canonize-native": false,
    };
    config.resolve.alias = {
      ...config.resolve.alias,
      "rdf-canonize-native": false,
    };
    return config;
  },
};

export default nextConfig;
