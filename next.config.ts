import type { NextConfig } from "next";

/** a request from a fediverse server, not a browser */
const federationAccept = {
  type: "header" as const,
  key: "accept",
  value: ".*application\\/((activity|ld)\\+json).*",
};

const nextConfig: NextConfig = {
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
    ];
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
