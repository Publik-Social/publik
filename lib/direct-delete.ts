/** Deleting private messages, here and at the other end. Shared by the website and the app. */
import { tellDirectDeleted } from "@/federation";
import { deleteConversation, deleteDirectReceived, deleteDirectSent, getDirectSent, listDirectSentTo } from "@/lib/direct";

export type DeleteDirectResult = { ok: boolean; error?: "unreachable" };

/**
 * Delete one message. Hers is deleted at the other end too; when their
 * server can't be reached it stays, unless she says `hereOnly`. Theirs is
 * only deleted here.
 */
export async function removeDirect(from: "me" | "them", id: string, hereOnly: boolean): Promise<DeleteDirectResult> {
  if (from === "them") {
    deleteDirectReceived(id);
    return { ok: true };
  }
  const message = getDirectSent(id);
  if (message) {
    const told = await tellDirectDeleted([message]);
    // one that was never delivered has nothing to delete over there
    if (!told && !hereOnly && message.delivery_state !== "failed") return { ok: false, error: "unreachable" };
    deleteDirectSent(message);
  }
  return { ok: true };
}

/** Delete a conversation: her messages at both ends, theirs only here. */
export async function removeConversation(actorUri: string, hereOnly: boolean): Promise<DeleteDirectResult> {
  const sent = listDirectSentTo(actorUri);
  const told = await tellDirectDeleted(sent);
  if (!told && !hereOnly && sent.some((m) => m.delivery_state !== "failed")) return { ok: false, error: "unreachable" };
  deleteConversation(actorUri, sent);
  return { ok: true };
}
