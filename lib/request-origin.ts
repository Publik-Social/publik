/**
 * The address a visitor used to reach this site, as "https://host". Behind a
 * host's proxy the forwarded headers carry it; locally it's plain http.
 * Recorded at setup as the site's address when PUBLIC_ORIGIN isn't set.
 */
export function originFromHeaders(h: Headers): string {
  const host = (h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000").split(",")[0].trim();
  const local = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host);
  const proto = h.get("x-forwarded-proto")?.split(",")[0].trim() || (local ? "http" : "https");
  return `${proto}://${host}`;
}
