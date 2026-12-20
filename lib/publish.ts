/** Publish path shared by the composer server action and the dev diagnostic route. */
import { createPost, type Kind, type NewMediaRef } from "@/lib/posts";
import type { Visibility } from "@/lib/privacy";

export async function publishPost(input: {
  kind: Kind;
  body: string;
  title?: string;
  url?: string;
  media?: NewMediaRef[];
  visibility?: Visibility;
}): Promise<{ id: string }> {
  // Stories are local-only (brief §5) but still carry their media — nothing
  // federates for them; the composer action federates everything else.
  return {
    id: createPost({
      kind: input.kind,
      body: input.body?.trim(),
      title: input.title?.trim() || undefined,
      url: input.url?.trim() || undefined,
      media: input.media,
      visibility: input.visibility,
    }),
  };
}
