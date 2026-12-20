"use client";

import { useRouter } from "next/navigation";
import { ReplyBox } from "@/components/reply-box";

/**
 * The composer under an open conversation in Messages: always there, like
 * a chat. It answers their newest message privately (lib/direct).
 */
export function ChatComposer({ itemId, objectUri, handle, firstName }: { itemId: string; objectUri: string; handle: string | null; firstName: string }) {
  const router = useRouter();
  return (
    <ReplyBox
      objectUri={objectUri}
      directItemId={itemId}
      handle={handle}
      showAudience={false}
      autoFocus={false}
      placeholder={`Write to ${firstName}`}
      submitLabel="Send"
      // a failed delivery shows "Not delivered. Retry" under the bubble
      onDone={() => router.refresh()}
    />
  );
}
