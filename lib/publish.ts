/** Publish path shared by the composer server action and the dev diagnostic route. */
import { createPost, type Kind, type NewMediaRef } from "@/lib/posts";

export async function publishPost(input: {
  kind: Kind;
  body: string;
  title?: string;
  url?: string;
  media?: NewMediaRef[];
}): Promise<{ id: string }> {
  // Stories stay local-first (brief §5); the composer action federates the rest.
  const publish = input.kind !== "story";
  return {
    id: createPost(
      {
        kind: input.kind,
        body: input.body?.trim(),
        title: input.title?.trim() || undefined,
        url: input.url?.trim() || undefined,
        media: publish ? input.media : [],
      },
      publish,
    ),
  };
}
