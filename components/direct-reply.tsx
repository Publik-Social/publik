"use client";

import { useRouter } from "next/navigation";
import { ReplyBox } from "@/components/reply-box";

/**
 * The composer under an open conversation in Messages: always there, like
 * a chat. It writes to that person privately (lib/direct). In a new
 * conversation (`start`), or an answer to a request, the sent message opens
 * as the conversation.
 */
export function ChatComposer({ actorUri, handle, firstName, start = false, autoFocus = start }: { actorUri: string; handle: string | null; firstName: string; start?: boolean; autoFocus?: boolean }) {
  const router = useRouter();
  return (
    <ReplyBox
      objectUri={actorUri}
      directTo={actorUri}
      handle={handle}
      showAudience={false}
      photos
      autoFocus={autoFocus}
      placeholder={`Write to ${firstName}`}
      submitLabel="Send"
      // a failed delivery shows "Not delivered. Retry" under the bubble
      onDone={() => (start ? router.replace(`/inbox?with=${encodeURIComponent(actorUri)}`) : router.refresh())}
    />
  );
}
