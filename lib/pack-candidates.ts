import { listFollowing } from "@/lib/social";
import { normalizeHandle, type StarterPack } from "@/lib/starter-packs";

/** Who the editor offers: the pack's people first (ticked), then everyone else she follows. */
export function packCandidates(pack?: StarterPack) {
  const inPack = (pack?.people ?? []).map((p) => ({ handle: p.handle, name: p.name, about: p.about, avatar: null as string | null, inPack: true }));
  const taken = new Set(inPack.map((p) => p.handle.toLowerCase()));
  const avatars = new Map<string, string | null>();
  const rest = [];
  for (const f of listFollowing()) {
    const handle = normalizeHandle(f.handle);
    if (!handle) continue;
    avatars.set(handle.toLowerCase(), f.avatar ?? null);
    if (taken.has(handle.toLowerCase())) continue;
    taken.add(handle.toLowerCase());
    rest.push({ handle, name: f.name, about: null, avatar: f.avatar ?? null, inPack: false });
  }
  for (const p of inPack) p.avatar = avatars.get(p.handle.toLowerCase()) ?? null;
  return [...inPack, ...rest];
}
