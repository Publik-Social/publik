/** Following everyone in a starter pack at once. Shared by the website and the app. */
import { followHandle } from "@/lib/follow";
import { followStates, type StarterPack } from "@/lib/starter-packs";

/**
 * Follow whoever in it she doesn't follow yet. Each follow is a lookup plus
 * a signed Follow to their server, so a few run at a time; one slow or
 * missing server doesn't stop the rest.
 */
export async function followPack(pack: StarterPack): Promise<{ followed: number; failed: number }> {
  const states = followStates();
  const todo = pack.people.filter((p) => !states.has(p.handle.toLowerCase())).map((p) => p.handle);
  let followed = 0;
  for (let i = 0; i < todo.length; i += 4) {
    const results = await Promise.all(todo.slice(i, i + 4).map((h) => followHandle(h)));
    followed += results.filter((r) => r.ok).length;
  }
  return { followed, failed: todo.length - followed };
}
