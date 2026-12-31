// Debug handle lookup — run: node scripts/lookup-test.mjs "@user@host"
import { createFederation, MemoryKvStore } from "@fedify/fedify";

const federation = createFederation({ kv: new MemoryKvStore() });
const ctx = federation.createContext(new Request("http://localhost:3000/"), undefined);

const targets = process.argv.slice(2);
for (const h of targets) {
  try {
    const actor = await ctx.lookupObject(h);
    console.log(h, "→", actor == null ? "NULL" : actor.id?.href ?? "(no id)");
  } catch (e) {
    console.log(h, "→ THREW:", String(e).slice(0, 140));
  }
}
