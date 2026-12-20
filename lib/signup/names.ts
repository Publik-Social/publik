export type Clean = { value?: string; error?: string };

// Rules for usernames (the part before the second @) and addresses
// (the <address>.publik.social part).

// Same shape Mastodon accepts for usernames.
export const USERNAME = /^[a-z0-9_]{1,30}$/;
// A DNS label: letters, digits and inner hyphens, 2 to 30 characters.
export const ADDRESS = /^[a-z0-9](?:[a-z0-9-]{0,28}[a-z0-9])$/;

export const RESERVED = new Set([
  "www", "hello", "help", "support", "admin", "root", "api", "app", "apps", "mail",
  "email", "smtp", "imap", "start", "signup", "account", "billing", "pay", "status",
  "blog", "docs", "news", "about", "legal", "terms", "privacy", "security", "abuse",
  "postmaster", "webmaster", "dev", "test", "staging", "demo", "cdn", "static",
  "assets", "media", "files", "ftp", "ns1", "ns2", "publik", "official", "team",
]);

export function cleanUsername(raw: unknown): Clean {
  const v = String(raw ?? "").trim().replace(/^@/, "").toLowerCase();
  if (!v) return { error: "Choose a username." };
  if (!USERNAME.test(v)) return { value: v, error: "Use 1 to 30 letters, numbers or underscores." };
  return { value: v };
}

export function cleanAddress(raw: unknown, fallback?: string): Clean {
  let v = String(raw ?? "").trim().toLowerCase();
  if (!v) v = String(fallback ?? "").replace(/_/g, "-").replace(/^-+|-+$/g, "");
  v = v.replace(/\.publik\.social$/, "");
  if (!v) return { error: "Choose an address." };
  if (!ADDRESS.test(v)) return { value: v, error: "Use 2 to 30 letters, numbers or hyphens, not starting or ending with a hyphen." };
  if (RESERVED.has(v)) return { value: v, error: "That address is reserved. Try another." };
  return { value: v };
}

export function cleanEmail(raw: unknown): Clean {
  const v = String(raw ?? "").trim();
  if (!v) return { error: "Add your email address." };
  if (v.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) return { value: v, error: "That doesn't look like an email address." };
  return { value: v };
}
