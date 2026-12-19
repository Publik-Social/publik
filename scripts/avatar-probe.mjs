import { createFederation, MemoryKvStore } from "@fedify/fedify";

const federation = createFederation({ kv: new MemoryKvStore() });
const ctx = federation.createContext(new Request("http://localhost:3000/"), undefined);

for (const target of ["@fedify@hollo.social", "https://mastodon.social/users/GossiTheDog"]) {
  try {
    const actor = await ctx.lookupObject(target);
    if (actor == null) { console.log(target, "→ NULL"); continue; }
    console.log(target, "→", actor.id?.href);
    // structural icon read
    const structural = (actor).icon;
    console.log("  structural .icon:", structural == null ? "null" : JSON.stringify(structural).slice(0, 120));
    // dereferencing accessor
    try {
      const icon = await actor.getIcon(ctx);
      console.log("  getIcon(ctx):", icon == null ? "null" : JSON.stringify(icon).slice(0, 120));
      const u = icon?.url;
      console.log("  icon.url:", typeof u === "string" ? u : u instanceof URL ? u.href : Array.isArray(u) ? u[0] : u == null ? "none" : JSON.stringify(u).slice(0, 80));
    } catch (e) { console.log("  getIcon threw:", String(e).slice(0, 100)); }
  } catch (e) { console.log(target, "→ THREW", String(e).slice(0, 100)); }
}
