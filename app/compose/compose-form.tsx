"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { ArrowRight, PenLine } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AudienceToggle } from "@/components/audience-toggle";
import type { Visibility } from "@/lib/privacy";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { createPostAction } from "@/app/actions";
import { compressImage, uploadImage } from "@/lib/upload-image";

const KINDS = [
  { value: "note", label: "Note", hint: "A short thought. Universally readable." },
  { value: "photo", label: "Photo", hint: "1–4 images, each with alt text. Compressed in your browser before upload." },
  { value: "article", label: "Article", hint: "Longform. Lives on its own canonical URL." },
  { value: "video", label: "Video", hint: "One clip, ≤ 50 MB, no editing. 16:9 landscape; a poster is grabbed from the first frame." },
  { value: "story", label: "Story", hint: "Gone after 24 hours. Local-first; not federated." },
] as const;

type StagedImage = { id: string; alt: string; busy: boolean };
type StagedVideo = { videoId: string | null; posterId: string | null; fileName: string; sizeMB: number };

const LIMIT = 500;
const VIDEO_LIMIT_MB = 50;

const compress = (file: File) => compressImage(file, 1600);
const uploadBlobAsImage = uploadImage;

/** Grab a poster frame from the video's first moments via <video> + canvas. */
async function makePoster(file: File): Promise<Blob | null> {
  const url = URL.createObjectURL(file);
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.src = url;
  try {
    await new Promise<void>((resolve, reject) => {
      video.onloadeddata = () => {
        video.currentTime = Math.min(0.5, (video.duration || 1) / 10);
        resolve();
      };
      video.onerror = () => reject(new Error("decode failed"));
      setTimeout(() => reject(new Error("poster timeout")), 8000);
    });
    await new Promise<void>((resolve) => {
      video.onseeked = () => resolve();
    });
    const canvas = document.createElement("canvas");
    const width = Math.min(1280, video.videoWidth || 1280);
    const scale = width / (video.videoWidth || 1280);
    canvas.width = width;
    canvas.height = Math.round((video.videoHeight || 720) * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    return await new Promise((resolve) => canvas.toBlob((b) => resolve(b), "image/jpeg", 0.85));
  } catch {
    return null; // poster is optional — the player shows the first frame itself
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function uploadOne(file: File): Promise<string | null> {
  const blob = await compress(file);
  return uploadBlobAsImage(blob, "image.jpg");
}

export default function ComposeForm({
  initialKind,
  followersOnly = false,
  defaultAudience = "private",
}: {
  initialKind?: string;
  /** her profile is private: posts go to followers only */
  followersOnly?: boolean;
  /** who a new post goes to unless she taps the audience chip */
  defaultAudience?: Visibility;
}) {
  const [audience, setAudience] = useState<Visibility>(defaultAudience);
  const [kind, setKind] = useState<string>(KINDS.some((k) => k.value === initialKind) ? initialKind! : "note");
  const [body, setBody] = useState("");
  const [images, setImages] = useState<StagedImage[]>([]);
  const [video, setVideo] = useState<StagedVideo | null>(null);
  const [uploading, setUploading] = useState(0);
  const [videoError, setVideoError] = useState<string | null>(null);
  const [story, setStory] = useState<{ refs: { id: string; alt_text?: string }[]; thumb: string | null } | null>(null);
  const [storyError, setStoryError] = useState<string | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const hint = KINDS.find((k) => k.value === kind)?.hint;

  const stageFiles = (files: FileList | null) => {
    if (!files) return;
    const room = Math.max(0, 4 - images.length - uploading);
    const chosen = Array.from(files).filter((f) => f.type.startsWith("image/")).slice(0, room);
    for (const file of chosen) {
      setUploading((n) => n + 1);
      uploadOne(file).then((id) => {
        setUploading((n) => n - 1);
        if (id) setImages((prev) => (prev.length >= 4 ? prev : [...prev, { id, alt: "", busy: false }]));
      });
    }
  };

  const stageVideo = async (file: File | undefined | null) => {
    setVideoError(null);
    if (!file) return;
    if (!file.type.startsWith("video/")) {
      setVideoError("That's not a video file.");
      return;
    }
    const sizeMB = file.size / 1024 / 1024;
    if (sizeMB > VIDEO_LIMIT_MB) {
      setVideoError(
        `That clip is ${Math.round(sizeMB)} MB — the cap is ${VIDEO_LIMIT_MB} MB (no server-side transcoding on a small box).`,
      );
      return;
    }
    setVideo({ videoId: null, posterId: null, fileName: file.name, sizeMB: Math.round(sizeMB) });
    setUploading((n) => n + 1);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch("/api/media", { method: "POST", body: form });
      if (!res.ok) throw new Error(((await res.json().catch(() => ({}))) as { error?: string }).error ?? "upload failed");
      const videoId = ((await res.json()) as { id: string }).id;
      setVideo((prev) => (prev ? { ...prev, videoId } : prev));
      const poster = await makePoster(file);
      if (poster) {
        const posterId = await uploadBlobAsImage(poster, "poster.jpg");
        setVideo((prev) => (prev ? { ...prev, posterId } : prev));
      }
    } catch (e) {
      setVideoError(String(e instanceof Error ? e.message : e));
      setVideo(null);
    } finally {
      setUploading((n) => n - 1);
    }
  };

  const setAlt = (id: string, alt: string) =>
    setImages((prev) => prev.map((img) => (img.id === id ? { ...img, alt } : img)));

  const removeImage = async (id: string) => {
    setImages((prev) => prev.filter((img) => img.id !== id));
    await fetch(`/api/media/${id}`, { method: "DELETE" }).catch(() => {});
  };

  const removeStory = async () => {
    if (story) for (const r of story.refs) await fetch(`/api/media/${r.id}`, { method: "DELETE" }).catch(() => {});
    setStory(null);
  };

  /** Stories are image-or-video, single item, gone in 24h (decision 2026-12-18). */
  const stageStory = async (file: File | undefined | null) => {
    setStoryError(null);
    if (!file) return;
    await removeStory();
    setUploading((n) => n + 1);
    try {
      if (file.type.startsWith("image/")) {
        const blob = await compress(file);
        const id = await uploadBlobAsImage(blob, "story.jpg");
        if (!id) throw new Error("upload failed");
        setStory({ refs: [{ id }], thumb: `/api/media/${id}` });
      } else if (file.type.startsWith("video/")) {
        if (file.size > VIDEO_LIMIT_MB * 1024 * 1024) {
          throw new Error(`Clip is ${Math.round(file.size / 1024 / 1024)} MB — cap is ${VIDEO_LIMIT_MB} MB.`);
        }
        const form = new FormData();
        form.append("file", file);
        const res = await fetch("/api/media", { method: "POST", body: form });
        if (!res.ok) throw new Error(((await res.json().catch(() => ({}))) as { error?: string }).error ?? "upload failed");
        const videoId = ((await res.json()) as { id: string }).id;
        const refs: { id: string }[] = [{ id: videoId }];
        let thumb: string | null = null;
        const poster = await makePoster(file);
        if (poster) {
          const posterId = await uploadBlobAsImage(poster, "poster.jpg");
          if (posterId) {
            refs.push({ id: posterId });
            thumb = `/api/media/${posterId}`;
          }
        }
        setStory({ refs, thumb });
      } else {
        throw new Error("Stories are images or video.");
      }
    } catch (e) {
      setStoryError(String(e instanceof Error ? e.message : e));
    } finally {
      setUploading((n) => n - 1);
    }
  };

  return (
    <form
      ref={formRef}
      action={createPostAction}
      className="flex flex-col gap-6"
      onSubmit={() => {
        const holder = formRef.current?.querySelector<HTMLInputElement>("input[name=media]");
        if (holder) {
          holder.value = JSON.stringify(
            kind === "video"
              ? [{ id: video?.videoId }, { id: video?.posterId }].filter((m) => m.id)
              : kind === "story"
                ? (story?.refs ?? [])
                : images.map((img) => ({ id: img.id, alt_text: img.alt })),
          );
        }
      }}
    >
      <input type="hidden" name="media" defaultValue="[]" />
      <input type="hidden" name="kind" value={kind} />

      <div className="grid gap-2">
        <span className="text-sm font-medium">Format</span>
        <div id="format" role="radiogroup" aria-label="Format" className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1 py-0.5">
          {KINDS.map((k) => (
            <button
              key={k.value}
              type="button"
              role="radio"
              aria-checked={kind === k.value}
              onClick={() => setKind(k.value)}
              className={`flex h-9 shrink-0 items-center rounded-lg px-4 text-sm font-medium transition-colors ${
                kind === k.value
                  ? "bg-foreground text-background"
                  : "bg-card text-muted-foreground ring-1 ring-border hover:bg-muted hover:text-foreground"
              }`}
            >
              {k.label}
            </button>
          ))}
        </div>
        <p className="text-xs text-muted-foreground">{hint}</p>
      </div>

      {kind === "article" && (
        <Link
          href="/write"
          className="flex items-center gap-3 rounded-2xl border border-primary/30 bg-primary/5 p-4 transition-colors hover:bg-primary/10 dark:bg-primary/15"
        >
          <PenLine className="size-5 shrink-0 text-highlight" />
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold">Write an essay here</span>
            <span className="block text-xs text-muted-foreground">
              The editor: cover, headings, images, drafts that save themselves. It lives on your own page.
            </span>
          </span>
          <ArrowRight className="size-4 shrink-0 text-muted-foreground" />
        </Link>
      )}

      {kind === "article" && (
        <div className="grid gap-4 rounded-2xl border bg-muted/30 p-4">
          <p className="text-xs font-medium text-muted-foreground">Or share an essay published elsewhere</p>
          <div className="grid gap-2">
            <Label htmlFor="title">Title</Label>
            <Input id="title" name="title" placeholder="Owning the handle" />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="url">Canonical URL</Label>
            <Input id="url" name="url" type="url" placeholder="https://loverus.se/essays/…" />
          </div>
        </div>
      )}

      <div className="grid gap-2">
        <Label htmlFor="body">{kind === "article" ? "Excerpt / teaser" : "Text"}</Label>
        <Textarea
          id="body"
          name="body"
          rows={kind === "article" ? 6 : 4}
          placeholder="Write slowly. It will still be readable tomorrow."
          value={body}
          onChange={(e) => setBody(e.target.value)}
        />
        <p className={`text-right text-xs ${body.length > LIMIT ? "text-destructive" : "text-muted-foreground"}`}>
          {body.length} / {LIMIT}
        </p>
      </div>

      {kind === "video" && (
        <div className="grid gap-3">
          <Label htmlFor="video">Clip (mp4/webm/mov, ≤ {VIDEO_LIMIT_MB} MB)</Label>
          <Input
            id="video"
            type="file"
            accept="video/mp4,video/webm,video/quicktime,video/*"
            disabled={uploading > 0}
            onChange={(e) => {
              stageVideo(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
          {videoError && <p className="text-xs font-medium text-destructive">{videoError}</p>}
          {video && (
            <div className="grid gap-2 rounded-2xl border bg-muted/30 p-3">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span className="truncate">{video.fileName}</span>
                <span>{video.sizeMB} MB</span>
              </div>
              {uploading > 0 && <p className="text-xs text-muted-foreground">uploading…</p>}
              {video.videoId && (
                <div className="grid gap-2">
                  <p className="text-xs">
                    {video.posterId ? "Ready — poster grabbed from the first frame." : "Ready (poster will be the first frame)."}
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="w-fit text-muted-foreground"
                    onClick={() => {
                      if (video.videoId) void fetch(`/api/media/${video.videoId}`, { method: "DELETE" }).catch(() => {});
                      if (video.posterId) void fetch(`/api/media/${video.posterId}`, { method: "DELETE" }).catch(() => {});
                      setVideo(null);
                    }}
                  >
                    Remove video
                  </Button>
                </div>
              )}
            </div>
          )}
          <p className="text-xs text-muted-foreground">
            16:9 landscape. The file is stored as-is (≤ {VIDEO_LIMIT_MB} MB) — smaller stays snappier on a small server.
          </p>
        </div>
      )}

      {kind === "story" && (
        <div className="grid gap-3">
          <Label htmlFor="storymedia">Image or video (gone in 24 hours)</Label>
          <Input
            id="storymedia"
            type="file"
            accept="image/*,video/mp4,video/webm,video/quicktime,video/*"
            disabled={uploading > 0}
            onChange={(e) => {
              stageStory(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
          {storyError && <p className="text-xs font-medium text-destructive">{storyError}</p>}
          {story && (
            <div className="grid gap-2 rounded-2xl border bg-muted/30 p-3">
              {story.thumb ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img src={story.thumb} alt="" className="h-32 w-20 rounded-xl object-cover ring-1 ring-border" />
              ) : (
                <div className="flex h-20 w-20 items-center justify-center rounded-xl border text-xs text-muted-foreground">
                  clip ready
                </div>
              )}
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="w-fit text-muted-foreground"
                onClick={() => void removeStory()}
              >
                Remove
              </Button>
            </div>
          )}
          <p className="text-xs text-muted-foreground">
            Optional caption below. Caption-only stories don&rsquo;t exist &mdash; ephemerals are visual.
          </p>
        </div>
      )}

      {kind === "photo" && (
        <div className="grid gap-3">
          <Label htmlFor="images">Images (up to 4)</Label>
          <Input
            id="images"
            type="file"
            accept="image/*"
            multiple
            disabled={images.length + uploading >= 4}
            onChange={(e) => {
              stageFiles(e.target.files);
              e.target.value = ""; // allow re-picking the same file later
            }}
          />
          {uploading > 0 && <p className="text-xs text-muted-foreground">compressing & uploading…</p>}
          {images.map((img) => (
            <div key={img.id} className="grid gap-2 rounded-2xl border bg-muted/30 p-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/api/media/${img.id}`} alt="" className="h-24 w-24 rounded-xl object-cover ring-1 ring-border" />
              <Input
                value={img.alt}
                onChange={(e) => setAlt(img.id, e.target.value)}
                placeholder="Alt text — describe what's in the image"
                aria-label="Alt text"
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="w-fit text-muted-foreground"
                onClick={() => removeImage(img.id)}
              >
                Remove image
              </Button>
            </div>
          ))}
          {images.length > 0 && images.some((img) => !img.alt) && (
            <p className="rounded-xl bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-300">Some images have no alt text — please describe them.</p>
          )}
        </div>
      )}

      <div className="flex items-center gap-3 border-t pt-5">
        <Button
          type="submit"
          className="h-10 px-6 font-semibold"
          disabled={uploading > 0 || (kind === "story" && (!story || story.refs.length === 0)) || (kind === "video" && !video?.videoId)}
        >
          Publish
        </Button>
        {kind === "story" ? (
          <span className="text-xs text-muted-foreground">for your followers · gone in 24h</span>
        ) : (
          <>
            <input type="hidden" name="visibility" value={followersOnly ? "private" : audience} />
            <AudienceToggle value={audience} onChange={setAudience} locked={followersOnly} />
            <span className="text-xs text-muted-foreground">
              {followersOnly || audience === "private" ? "on your page for followers, and sent to them" : "on your public page, and sent to your followers"}
            </span>
          </>
        )}
      </div>
    </form>
  );
}
