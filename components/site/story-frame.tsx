"use client";

import { StoryCanvas } from "@/components/story-canvas";
import { ActorAvatar } from "@/components/actor-avatar";
import { mediaStyle } from "@/lib/story-style";
import type { StoryItem } from "@/components/story-viewer";

/** One story as the viewer shows it, paused, framed for the landing page. */
export function StoryFrame({ story, name, handle, avatar }: { story: StoryItem; name: string; handle: string; avatar: string }) {
  const still = story.media[0];
  const style = story.style!;
  return (
    <div className="relative aspect-[9/16] overflow-hidden rounded-(--r-media) bg-black text-white [container-type:inline-size]">
      <StoryCanvas
        style={style}
        body={story.body}
        publishedAt={story.published_at}
        author={name}
        media={
          /* eslint-disable-next-line @next/next/no-img-element */
          <img src={still.path} alt={still.alt_text ?? ""} className="size-full" style={mediaStyle(style)} />
        }
      />
      <div className="absolute inset-x-0 top-0 z-20 flex gap-1 px-3 pt-3">
        <span className="relative h-[3px] flex-1 overflow-hidden rounded-full">
          <span className="absolute inset-0 bg-current opacity-30" />
          <span className="relative block h-full w-2/5 rounded-full bg-current" />
        </span>
      </div>
      <div className="absolute inset-x-0 top-0 z-20 flex items-center gap-2.5 bg-gradient-to-b from-black/60 to-transparent px-3 pt-7 pb-6">
        <ActorAvatar src={avatar} name={name} handle={handle} size={32} />
        <span className="text-[14.5px] font-semibold">{name}</span>
        <span className="text-[13.5px] opacity-70">2h</span>
      </div>
    </div>
  );
}
