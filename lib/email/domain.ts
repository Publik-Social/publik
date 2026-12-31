import { resolve4, resolve6, resolveMx } from "node:dns/promises";

type Mx = { exchange: string }[];
export type DomainDeps = { mx: (host: string) => Promise<Mx>; addresses: (host: string) => Promise<unknown>[] };
const defaultDeps: DomainDeps = { mx: resolveMx, addresses: (host) => [resolve4(host), resolve6(host)] };

/** a domain that certainly gets email: when even this one seems not to, our own lookups are broken */
const CERTAIN = "gmail.com";
const NO = ["ENODATA", "ENOTFOUND"];
const code = (error: unknown) => (error as { code?: string } | null)?.code ?? "";

async function looksLike(host: string, deps: DomainDeps): Promise<boolean> {
  try {
    const mx = await deps.mx(host);
    // one empty name means "no email here" (RFC 7505)
    if (mx.length > 0) return mx.some((m) => m.exchange !== "" && m.exchange !== ".");
  } catch (error) {
    if (!NO.includes(code(error))) return true;
  }
  // without MX records, email goes to the domain's own address
  const found = await Promise.allSettled(deps.addresses(host));
  return found.some((r) => r.status === "fulfilled" || !NO.includes(code(r.reason)));
}

/**
 * Whether the domain of an address gets email at all. Emails to made-up or
 * misspelled domains bounce, and bounces make mail services trust the sender
 * less. Only a clear no counts: when the question can't be answered, it's yes.
 */
export async function getsEmail(email: string, deps: DomainDeps = defaultDeps): Promise<boolean> {
  const host = email.slice(email.lastIndexOf("@") + 1).toLowerCase();
  if (host === CERTAIN || (await looksLike(host, deps))) return true;
  return !(await looksLike(CERTAIN, deps));
}
