"use client";

import dynamic from "next/dynamic";
import { useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Scissors, X } from "lucide-react";
import { Sheet } from "@/components/sheet";
import { SwitchRow } from "@/components/switch-row";
import { Button } from "@/components/ui/button";
import { fieldClass } from "@/components/ui/input";
import type { PostMedia } from "@/lib/use-post-media";
import { VIDEO_LIMIT_MB } from "@/lib/video-poster";

const VideoTrimmer = dynamic(() => import("@/app/compose/video-trimmer").then((m) => m.VideoTrimmer), { ssr: false });

const round = "absolute top-2 right-2 flex size-8 items-center justify-center rounded-full bg-background/90 text-foreground hover:bg-background";

/**
 * The photos or the video in the post box, under her words. What can be
 * decided about a photo is on the photo: a tap opens its description and
 * the print quality. One photo fills the box, several are a row to swipe.
 */
export function PostMediaView({
  media,
  about,
  onAbout,
  onPostAnyway,
}: {
  media: PostMedia;
  /** the photo she is describing, or the question about those without a description */
  about: { describe: string } | "missing" | null;
  onAbout: (next: { describe: string } | "missing" | null) => void;
  onPostAnyway: () => void;
}) {
  const { images, video, trimming } = media;
  const [dragKey, setDragKey] = useState<string | null>(null);
  const one = images.length === 1;
  const photo = about && about !== "missing" ? images.find((i) => i.key === about.describe) : undefined;

  return (
    <>
      {images.length > 0 && (
        <div className={one ? "mt-2" : "no-scrollbar mt-2 flex gap-2 overflow-x-auto"}>
          {images.map((img) => (
            <div
              key={img.key}
              draggable={!one}
              onDragStart={(e) => {
                setDragKey(img.key);
                e.dataTransfer.effectAllowed = "move";
              }}
              onDragOver={(e) => {
                if (!dragKey) return;
                e.preventDefault();
                e.stopPropagation();
              }}
              onDrop={(e) => {
                if (!dragKey) return;
                e.preventDefault();
                e.stopPropagation();
                media.moveImage(dragKey, img.key);
                setDragKey(null);
              }}
              onDragEnd={() => setDragKey(null)}
              className={`relative shrink-0 overflow-hidden rounded-(--r-media) bg-muted ${one ? "w-full" : "size-[168px]"} ${dragKey === img.key ? "opacity-50" : ""}`}
            >
              <button type="button" onClick={() => onAbout({ describe: img.key })} aria-label={img.alt.trim() ? `Photo: ${img.alt.trim()}. Change` : "Describe this photo"} className="block size-full cursor-pointer">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={img.preview} alt="" draggable={false} className={one ? "max-h-[340px] min-h-[120px] w-full object-cover" : "size-full object-cover"} />
                <span className="absolute bottom-2 left-2 flex h-7 items-center rounded-lg bg-background/90 px-2.5 font-mono text-[10.5px] font-semibold tracking-[0.06em] text-foreground">
                  {img.alt.trim() ? "ALT ✓" : "+ ALT"}
                </span>
              </button>
              {!img.id && <span className="pointer-events-none absolute inset-0 animate-pulse bg-background/40" role="status" aria-label="Uploading" />}
              <button type="button" onClick={() => media.removeImage(img.key)} aria-label="Remove photo" className={round}>
                <X className="size-4" />
              </button>
            </div>
          ))}
        </div>
      )}

      {video && (
        <div className="relative mt-2 w-fit max-w-full overflow-hidden rounded-(--r-media) bg-muted">
          {video.preview ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img src={video.preview} alt="" className={video.height > video.width ? "h-[300px] w-auto" : "max-h-[340px] w-full object-cover"} />
          ) : (
            <div role="status" className="flex h-[160px] w-[260px] max-w-full items-center justify-center text-[13px] text-muted-foreground">
              {video.videoId ? "Clip ready" : "Uploading…"}
            </div>
          )}
          {video.videoId && (
            <button
              type="button"
              onClick={() => media.setTrimming({ file: video.source, part: video.part })}
              aria-label="Trim video"
              className="absolute bottom-2 left-2 flex h-8 items-center gap-1.5 rounded-full bg-background/90 px-3 text-[13px] font-medium text-foreground hover:bg-background"
            >
              <Scissors className="size-3.5" />
              Trim
            </button>
          )}
          <button type="button" onClick={media.removeVideo} aria-label="Remove video" className={round}>
            <X className="size-4" />
          </button>
        </div>
      )}

      {trimming && (
        <OnBody>
          <VideoTrimmer
            file={trimming.file}
            initial={trimming.part}
            tooBig={trimming.file.size > VIDEO_LIMIT_MB * 1024 * 1024}
            onClose={() => media.setTrimming(null)}
            onDone={(clip, part) => {
              media.setTrimming(null);
              void media.stageVideo(clip, trimming.file, part);
            }}
          />
        </OnBody>
      )}

      {photo && (
        <OnBody>
          <Sheet onClose={() => onAbout(null)} label="Your photo">
            <div className="max-h-[80dvh] overflow-y-auto">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={photo.preview} alt="" className="max-h-[36dvh] w-full rounded-(--r-media) object-contain" />
              <label htmlFor="alt" className="mt-4 block text-[13.5px] font-medium">
                Describe it for people who can&rsquo;t see it
              </label>
              <textarea
                id="alt"
                autoFocus
                rows={2}
                value={photo.alt}
                onChange={(e) => media.describe(photo.key, e.target.value)}
                onKeyDown={(e) => {
                  if (e.key !== "Enter" || e.shiftKey) return;
                  e.preventDefault();
                  onAbout(null);
                }}
                placeholder="A snowy street seen from a kitchen window, early morning"
                className={`${fieldClass} mt-2 mb-4 resize-none px-3.5 py-[11px]`}
              />
              <SwitchRow
                name="print_quality"
                checked={media.printQuality}
                disabled={media.uploading > 0}
                onChange={media.togglePrintQuality}
                title={one ? "Keep print quality" : `Keep print quality for all ${images.length} photos`}
                description={
                  media.printQuality
                    ? `Your full-size ${one ? "photo is" : "photos are"} saved too, only for you, without the location. Uses about ${media.originalMB} MB of your storage.`
                    : `For prints larger than a postcard. Also saves the full-size ${one ? "photo" : "photos"}, about ${media.originalMB} MB. You can’t add it after posting.`
                }
              />
            </div>
            <Button type="button" size="lg" className="mt-3 w-full" onClick={() => onAbout(null)}>
              Done
            </Button>
          </Sheet>
        </OnBody>
      )}

      {/* the gentle check before posting */}
      {about === "missing" && (
        <OnBody>
          <Sheet onClose={() => onAbout(null)} label="Photos without a description">
            <p className="font-serif text-[21px] leading-snug">
              {media.missingAlt === 1 ? "One photo has no description." : `${media.missingAlt} photos have no description.`}
            </p>
            <p className="mt-1.5 text-[14px] text-muted-foreground">People who use screen readers hear the description instead of seeing the photo.</p>
            <div className="mt-5 flex justify-end gap-2">
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  onAbout(null);
                  onPostAnyway();
                }}
              >
                Post anyway
              </Button>
              <Button
                type="button"
                onClick={() => {
                  const next = images.find((i) => !i.alt.trim());
                  onAbout(next ? { describe: next.key } : null);
                }}
              >
                Add now
              </Button>
            </div>
          </Sheet>
        </OnBody>
      )}
    </>
  );
}

/** Clear of the post box, so a sheet covers the page and not only its column. */
const OnBody = ({ children }: { children: ReactNode }) => createPortal(children, document.body);
