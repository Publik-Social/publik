"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { AudioLines, ImageIcon, Scissors, Video as VideoIcon, X } from "lucide-react";
import { SwitchRow } from "@/components/switch-row";
import { AudienceToggle } from "@/components/audience-toggle";
import { FirstAudience } from "@/components/first-audience";
import { Sheet } from "@/components/sheet";
import { GroupAudience, PostToPicker, postLabel, type PostToGroup } from "@/components/post-to-picker";
import { LanguagePicker } from "@/components/language-picker";
import { ActorAvatar } from "@/components/actor-avatar";
import { EssayIcon, StoryMark } from "@/components/icons";
import { Button } from "@/components/ui/button";
import { takePhotos } from "@/lib/handed-photos";
import type { Visibility } from "@/lib/privacy";
import { createPostAction } from "@/app/actions";
import { compressImage, uploadImage, uploadOriginal } from "@/lib/upload-image";
import { makePoster, uploadVideo, VIDEO_LIMIT_MB } from "@/lib/video-poster";
import type { ComposerPodcast } from "@/lib/podcast";
import type { Range } from "@/lib/trim-video";
import { EpisodeComposer } from "./episode-composer";
import { VideoTrimmer } from "./video-trimmer";
import { fieldClass } from "@/components/ui/input";

/**
 * The one composer for notes, photos and video (new-post workshop,
 * 2026-12-20). There is no format picker: what she attaches decides it.
 * Text only is a note, 1–4 photos a photo post, a clip a video post, an
 * audio file a podcast episode (episode-composer takes over), and
 * the mono kicker at the top says which. Text is set in the reading serif,
 * the way it will be read. Photos and clips come from the bar, a paste or
 * a drop; each photo carries an ALT badge instead of a form field. The
 * text is kept as a local draft until it's posted. Stories and essays
 * have their own editors (the links in the bar).
 */

type StagedImage = { key: string; file: File; id: string | null; preview: string; alt: string };
type StagedVideo = {
  videoId: string | null;
  posterId: string | null;
  preview: string | null;
  fileName: string;
  width: number;
  height: number;
  /** the file she picked, and the part of it that was cut out, to trim again */
  source: File;
  part: Range | null;
};

const LIMIT = 500;
const MAX_PHOTOS = 4;
const DRAFT_KEY = "publik:compose-draft";
const newKey = () => Math.random().toString(36).slice(2);

export function PostComposer({
  defaultAudience = "private",
  defaultLanguage = null,
  myLanguages = [],
  me,
  overlay = false,
  podcast,
  asking = false,
  groups = [],
  initialGroup = "",
  askAudience = false,
}: {
  /** her first post, and nobody follows her: ask once who can see it */
  askAudience?: boolean;
  /** groups she joined: "Post to" lists them */
  groups?: PostToGroup[];
  /** "Write in the group" from her Groups tab: that group, already picked */
  initialGroup?: string;
  /** who a new post goes to unless she taps the audience chip */
  defaultAudience?: Visibility;
  /** the language a new post starts in (her last one) */
  defaultLanguage?: string | null;
  /** her reading languages: top of the language list */
  myLanguages?: string[];
  me: { name: string; avatarUrl: string | null };
  /** opened over the home page: Cancel goes back instead of home */
  overlay?: boolean;
  /** her show, for when she picks an audio file */
  podcast: ComposerPodcast;
  /** a question for her listeners: an ordinary note whose replies she can keep for an episode */
  asking?: boolean;
}) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const areaRef = useRef<HTMLTextAreaElement>(null);
  const photoInput = useRef<HTMLInputElement>(null);
  const videoInput = useRef<HTMLInputElement>(null);
  const audioInput = useRef<HTMLInputElement>(null);
  const [audio, setAudio] = useState<File | null>(null);
  const confirmed = useRef(false);
  const [audience, setAudience] = useState<Visibility>(defaultAudience);
  const [toGroup, setToGroup] = useState(groups.some((g) => g.actorUri === initialGroup) ? initialGroup : "");
  const [language, setLanguage] = useState<string | null>(defaultLanguage);
  const [body, setBody] = useState("");
  const [images, setImages] = useState<StagedImage[]>([]);
  const [video, setVideo] = useState<StagedVideo | null>(null);
  /** the video she is choosing a part of */
  const [trimming, setTrimming] = useState<{ file: File; part: Range | null } | null>(null);
  const [uploading, setUploading] = useState(0);
  const [printQuality, setPrintQuality] = useState(false);
  // what the queued uploads below need to know now, not when they were queued
  const wantOriginals = useRef(false);
  const removed = useRef(new Set<string>());
  /** media ids whose original is on the server */
  const originals = useRef(new Set<string>());
  const originalQueue = useRef<Promise<void>>(Promise.resolve());
  const [error, setError] = useState<string | null>(null);
  const [altFor, setAltFor] = useState<string | null>(null);
  const [askAlt, setAskAlt] = useState(false);
  const [askWho, setAskWho] = useState(false);
  // she answered the question, or already picked an audience for this post herself
  const [answered, setAnswered] = useState(false);
  const chose = useRef(false);
  const [dragging, setDragging] = useState(false);
  const [dragKey, setDragKey] = useState<string | null>(null);

  const kind = video ? "video" : images.length > 0 ? "photo" : "note";
  const kicker = video ? "Video" : images.length > 0 ? `Photos · ${images.length}` : asking ? "Question" : "Note";
  const ready = uploading === 0 && (body.trim().length > 0 || images.length > 0 || Boolean(video?.videoId)) && body.length <= LIMIT;

  // the local draft: text only (uploads are already on the server)
  useEffect(() => {
    const saved = localStorage.getItem(DRAFT_KEY);
    // read after mount: SSR must match the first paint
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (saved) setBody(saved);
    areaRef.current?.focus();
  }, []);
  useEffect(() => {
    if (body) localStorage.setItem(DRAFT_KEY, body);
    else localStorage.removeItem(DRAFT_KEY);
  }, [body]);

  const close = useCallback(() => {
    if (overlay) router.back();
    else router.push("/");
  }, [overlay, router]);

  useEffect(() => {
    if (!overlay) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !altFor && !askAlt && !askWho && !audio && !trimming) close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [overlay, close, altFor, askAlt, askWho, audio, trimming]);

  /** One at a time: full-size photos are big, and a small server holds each in memory. */
  const keepOriginal = (key: string, id: string, file: File) => {
    setUploading((n) => n + 1);
    originalQueue.current = originalQueue.current
      .then(async () => {
        if (!wantOriginals.current || removed.current.has(key)) return;
        await uploadOriginal(id, file);
        originals.current.add(id);
      })
      .catch((e) => {
        if (removed.current.has(key)) return;
        // all or none, so the switch always tells the truth
        dropOriginals();
        setError(`${e instanceof Error ? e.message : e} The photos stay in standard quality.`);
      })
      .finally(() => setUploading((n) => n - 1));
  };

  const dropOriginals = () => {
    wantOriginals.current = false;
    setPrintQuality(false);
    for (const id of originals.current) void fetch(`/api/media/${id}/original`, { method: "DELETE" }).catch(() => {});
    originals.current.clear();
  };

  const togglePrintQuality = (on: boolean) => {
    setError(null);
    if (!on) return dropOriginals();
    wantOriginals.current = true;
    setPrintQuality(true);
    for (const img of images) if (img.id) keepOriginal(img.key, img.id, img.file);
  };

  const addPhotos = (files: File[]) => {
    setError(null);
    if (video) {
      setError("A post has photos or one video, not both. Remove the video first.");
      return;
    }
    const room = Math.max(0, MAX_PHOTOS - images.length);
    if (files.length > room) setError(`Up to ${MAX_PHOTOS} photos in one post.`);
    for (const file of files.slice(0, room)) {
      const key = newKey();
      const preview = URL.createObjectURL(file);
      setImages((prev) => [...prev, { key, file, id: null, preview, alt: "" }]);
      setUploading((n) => n + 1);
      compressImage(file, 1600)
        .then((blob) => uploadImage(blob, "image.jpg"))
        .then((id) => {
          if (id) {
            setImages((prev) => prev.map((img) => (img.key === key ? { ...img, id } : img)));
            if (wantOriginals.current) keepOriginal(key, id, file);
          } else {
            setImages((prev) => prev.filter((img) => img.key !== key));
            setError("A photo didn't upload. Try it again.");
          }
        })
        .catch((e) => {
          setImages((prev) => prev.filter((img) => img.key !== key));
          setError(String(e instanceof Error ? e.message : e));
        })
        .finally(() => setUploading((n) => n - 1));
    }
  };

  const addVideo = (file: File) => {
    setError(null);
    if (images.length > 0) {
      setError("A post has photos or one video, not both. Remove the photos first.");
      return;
    }
    // too big to go up as it is: she picks a part, and it's made to fit
    if (file.size > VIDEO_LIMIT_MB * 1024 * 1024) setTrimming({ file, part: null });
    else void stageVideo(file, file, null);
  };

  const stageVideo = async (file: File, source: File, part: Range | null) => {
    if (video) removeVideo();
    setVideo({ videoId: null, posterId: null, preview: null, fileName: file.name, width: 0, height: 0, source, part });
    setUploading((n) => n + 1);
    try {
      const [videoId, poster] = await Promise.all([uploadVideo(file), makePoster(file)]);
      const posterId = poster.blob ? await uploadImage(poster.blob, "poster.jpg").catch(() => null) : null;
      setVideo({
        videoId,
        posterId,
        preview: poster.blob ? URL.createObjectURL(poster.blob) : null,
        fileName: file.name,
        width: poster.width,
        height: poster.height,
        source,
        part,
      });
    } catch (e) {
      setError(String(e instanceof Error ? e.message : e));
      setVideo(null);
    } finally {
      setUploading((n) => n - 1);
    }
  };

  const addFiles = (files: File[]) => {
    const pics = files.filter((f) => f.type.startsWith("image/"));
    const clip = files.find((f) => f.type.startsWith("video/"));
    const sound = files.find((f) => f.type.startsWith("audio/"));
    if (sound && images.length === 0 && !video) setAudio(sound);
    else if (sound) setError("An episode is a post of its own. Remove the photos or video first.");
    else if (pics.length > 0) addPhotos(pics);
    else if (clip) addVideo(clip);
  };

  const removeImage = (key: string) => {
    const img = images.find((i) => i.key === key);
    removed.current.add(key);
    if (img?.id) originals.current.delete(img.id);
    setImages((prev) => prev.filter((i) => i.key !== key));
    if (img?.id) void fetch(`/api/media/${img.id}`, { method: "DELETE" }).catch(() => {});
  };

  const removeVideo = () => {
    if (video?.videoId) void fetch(`/api/media/${video.videoId}`, { method: "DELETE" }).catch(() => {});
    if (video?.posterId) void fetch(`/api/media/${video.posterId}`, { method: "DELETE" }).catch(() => {});
    setVideo(null);
  };

  const moveImage = (from: string, to: string) => {
    if (from === to) return;
    setImages((prev) => {
      const list = [...prev];
      const a = list.findIndex((i) => i.key === from);
      const b = list.findIndex((i) => i.key === to);
      if (a < 0 || b < 0) return prev;
      const [item] = list.splice(a, 1);
      list.splice(b, 0, item);
      return list;
    });
  };

  const originalMB = Math.max(1, Math.round(images.reduce((sum, i) => sum + i.file.size, 0) / 1024 / 1024));
  const missingAlt = images.filter((i) => !i.alt.trim()).length;

  // photos picked on the home page
  useEffect(() => {
    const files = takePhotos();
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (files.length > 0) addPhotos(files);
    // once, when the composer opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const submit = () => {
    if (!ready) return;
    if (missingAlt > 0 && !confirmed.current) {
      setAskAlt(true);
      return;
    }
    if (askAudience && !toGroup && !answered && !chose.current) {
      setAskWho(true);
      return;
    }
    formRef.current?.requestSubmit();
  };

  const media =
    kind === "video"
      ? [
          { id: video?.videoId, width: video?.width || undefined, height: video?.height || undefined },
          { id: video?.posterId },
        ].filter((m) => m.id)
      : images.filter((i) => i.id).map((i) => ({ id: i.id, alt_text: i.alt.trim() }));

  if (audio) {
    return (
      <EpisodeComposer
        key={`${audio.name}-${audio.size}`}
        file={audio}
        onFile={setAudio}
        onCancel={() => setAudio(null)}
        notes={body}
        onPublished={() => localStorage.removeItem(DRAFT_KEY)}
        podcast={podcast}
        defaultLanguage={defaultLanguage}
        myLanguages={myLanguages}
      />
    );
  }

  const altImage = images.find((i) => i.key === altFor) ?? null;

  return (
    <form
      ref={formRef}
      action={createPostAction}
      onSubmit={() => localStorage.removeItem(DRAFT_KEY)}
      onPaste={(e) => {
        const files = Array.from(e.clipboardData.files);
        if (files.length > 0) {
          e.preventDefault();
          addFiles(files);
        }
      }}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes("Files")) {
          e.preventDefault();
          setDragging(true);
        }
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false);
      }}
      onDrop={(e) => {
        if (e.dataTransfer.files.length === 0) return;
        e.preventDefault();
        setDragging(false);
        addFiles(Array.from(e.dataTransfer.files));
      }}
      className={`relative flex flex-1 flex-col ${dragging ? "ring-2 ring-highlight ring-inset" : ""}`}
    >
      {answered && <input type="hidden" name="remember" value="1" />}
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="media" value={JSON.stringify(media)} />
      <input type="hidden" name="visibility" value={toGroup ? "public" : audience} />
      <input type="hidden" name="language" value={language ?? ""} />
      {asking && <input type="hidden" name="asking" value="1" />}

      {/* Cancel · what it is · Post */}
      <div className="flex h-[54px] shrink-0 items-center justify-between gap-3 border-b px-(--gutter) sm:h-14 sm:px-6">
        <button type="button" onClick={close} className="-ml-2 h-9 rounded-lg px-2 text-[14.5px] text-ink-2 hover:bg-muted hover:text-foreground">
          Cancel
        </button>
        <span className="font-mono text-[11px] font-medium tracking-[0.08em] text-highlight uppercase" aria-live="polite">
          {kicker}
        </span>
        <Button type="button" onClick={submit} disabled={!ready} className="max-w-[12rem] sm:invisible">
          <span className="truncate">{postLabel(groups, toGroup)}</span>
        </Button>
      </div>

      <div className="flex-1 px-(--gutter) pt-4 pb-6 sm:px-6">
        <div className="flex items-center gap-2.5">
          <ActorAvatar src={me.avatarUrl} name={me.name} size={30} />
          <span className="text-[14.5px] font-semibold">{me.name}</span>
          <span className="ml-auto flex items-center">
            <LanguagePicker value={language} onChange={setLanguage} mine={myLanguages} />
            <PostToPicker groups={groups} value={toGroup} onChange={setToGroup} />
            {!toGroup && (
              <AudienceToggle
                value={audience}
                onChange={(next) => {
                  chose.current = true;
                  setAudience(next);
                }}
              />
            )}
          </span>
        </div>
        <GroupAudience group={groups.find((g) => g.actorUri === toGroup)} className="mt-3" />
        <textarea
          ref={areaRef}
          name="body"
          value={body}
          onChange={(e) => setBody(e.target.value)}
          onKeyDown={(e) => {
            if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
              e.preventDefault();
              submit();
            }
          }}
          rows={3}
          placeholder={asking && kind === "note" ? "What do you want to ask your listeners?" : kind === "note" ? "Write a post" : "Say something about it (optional)"}
          aria-label="Text"
          className="field-sizing-content mt-3 min-h-[96px] w-full resize-none bg-transparent font-serif text-[21px] leading-[1.38] text-foreground outline-none placeholder:text-muted-foreground placeholder:italic sm:text-[23px]"
        />

        {images.length > 0 && (
          <div className="no-scrollbar -mx-(--gutter) mt-3 flex gap-2 overflow-x-auto px-(--gutter) sm:mx-0 sm:px-0">
            {images.map((img) => (
              <div
                key={img.key}
                draggable
                onDragStart={(e) => {
                  setDragKey(img.key);
                  e.dataTransfer.effectAllowed = "move";
                }}
                onDragOver={(e) => {
                  if (dragKey) {
                    e.preventDefault();
                    e.stopPropagation();
                  }
                }}
                onDrop={(e) => {
                  if (!dragKey) return;
                  e.preventDefault();
                  e.stopPropagation();
                  moveImage(dragKey, img.key);
                  setDragKey(null);
                }}
                onDragEnd={() => setDragKey(null)}
                className={`relative size-[132px] shrink-0 overflow-hidden rounded-(--r-media) bg-muted ${dragKey === img.key ? "opacity-50" : ""}`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={img.preview} alt={img.alt} className="size-full object-cover" />
                {!img.id && <span className="absolute inset-0 animate-pulse bg-background/40" aria-label="Uploading" />}
                <button
                  type="button"
                  onClick={() => setAltFor(img.key)}
                  className={`absolute bottom-1.5 left-1.5 flex h-8 items-center rounded-lg px-2.5 font-mono text-[10.5px] font-semibold tracking-[0.06em] ${
                    img.alt.trim() ? "bg-background/90 text-foreground" : "bg-foreground/75 text-background"
                  }`}
                  aria-label={img.alt.trim() ? "Edit description" : "Describe this photo"}
                >
                  {img.alt.trim() ? "ALT ✓" : "+ ALT"}
                </button>
                <button
                  type="button"
                  onClick={() => removeImage(img.key)}
                  aria-label="Remove photo"
                  className="absolute top-1.5 right-1.5 flex size-8 items-center justify-center rounded-full bg-foreground/60 text-background hover:bg-foreground/80"
                >
                  <X className="size-4" />
                </button>
              </div>
            ))}
            {images.length < MAX_PHOTOS && (
              <button
                type="button"
                onClick={() => photoInput.current?.click()}
                aria-label="Add another photo"
                className="flex size-[132px] shrink-0 items-center justify-center rounded-(--r-media) border-[1.5px] border-dashed border-input text-[26px] text-muted-foreground hover:bg-muted"
              >
                +
              </button>
            )}
          </div>
        )}
        {images.length > 1 && <p className="mt-2 text-[13px] text-muted-foreground max-sm:hidden">Drag to reorder. Tap ALT to describe a photo.</p>}
        {images.length === 1 && <p className="mt-2 text-[13px] text-muted-foreground">Tap ALT to describe the photo for people who can&rsquo;t see it.</p>}

        {images.length > 0 && (
          <div className="mt-3">
            <SwitchRow
              name="print_quality"
              checked={printQuality}
              disabled={uploading > 0}
              onChange={togglePrintQuality}
              title="Keep print quality"
              description={
                printQuality
                  ? `Your full-size ${images.length === 1 ? "photo is" : "photos are"} saved too, only for you, without the location. Uses about ${originalMB} MB of your storage.`
                  : `For prints larger than a postcard. Also saves the full-size ${images.length === 1 ? "photo" : "photos"}, about ${originalMB} MB. You can’t add it after posting.`
              }
            />
          </div>
        )}

        {video && (
          <div className="relative mt-3 w-fit max-w-full overflow-hidden rounded-(--r-media) bg-muted">
            {video.preview ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={video.preview}
                alt=""
                className={video.height > video.width ? "h-[240px] w-auto" : "h-auto w-[min(100%,360px)]"}
              />
            ) : (
              <div className="flex h-[160px] w-[260px] items-center justify-center text-[13px] text-muted-foreground">
                {video.videoId ? "Clip ready" : "Uploading…"}
              </div>
            )}
            <span className="absolute bottom-1.5 left-1.5 rounded-lg bg-foreground/70 px-2 py-1 font-mono text-[10.5px] tracking-[0.06em] text-background uppercase">
              {video.videoId ? (video.height > video.width ? "Video · portrait" : "Video") : "Uploading"}
            </span>
            {video.videoId && (
              <button
                type="button"
                onClick={() => setTrimming({ file: video.source, part: video.part })}
                aria-label="Trim video"
                className="absolute top-1.5 left-1.5 flex h-8 items-center gap-1.5 rounded-full bg-foreground/60 px-3 text-[13px] font-medium text-background hover:bg-foreground/80"
              >
                <Scissors className="size-3.5" />
                Trim
              </button>
            )}
            <button
              type="button"
              onClick={removeVideo}
              aria-label="Remove video"
              className="absolute top-1.5 right-1.5 flex size-8 items-center justify-center rounded-full bg-foreground/60 text-background hover:bg-foreground/80"
            >
              <X className="size-4" />
            </button>
          </div>
        )}

        {images.length === 0 && !video && (
          <p className="mt-4 rounded-(--r-media) border-[1.5px] border-dashed border-input px-4 py-4 text-center text-[13.5px] text-muted-foreground max-sm:hidden">
            Drop photos, a video or a podcast episode here
          </p>
        )}
        {error && <p className="mt-3 text-[13.5px] font-medium text-destructive">{error}</p>}
      </div>

      {/* the bar: attach, the other editors, the count, Post (desktop) */}
      <div className="sticky bottom-0 flex shrink-0 items-center gap-2 border-t bg-background px-(--gutter) pt-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:bg-card sm:px-6">
        <input
          ref={photoInput}
          type="file"
          accept="image/*"
          multiple
          hidden
          onChange={(e) => {
            addPhotos(Array.from(e.target.files ?? []));
            e.target.value = "";
          }}
        />
        <input
          ref={videoInput}
          type="file"
          accept="video/mp4,video/webm,video/quicktime,video/*"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) addVideo(f);
            e.target.value = "";
          }}
        />
        <input
          ref={audioInput}
          type="file"
          accept=".mp3,.m4a,audio/mpeg,audio/mp4,audio/x-m4a"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) setAudio(f);
            e.target.value = "";
          }}
        />
        <Tool label="Photos" onClick={() => photoInput.current?.click()} disabled={Boolean(video) || images.length >= MAX_PHOTOS}>
          <ImageIcon className="size-[17px]" strokeWidth={1.6} />
        </Tool>
        <Tool label="Video" onClick={() => videoInput.current?.click()} disabled={images.length > 0 || uploading > 0}>
          <VideoIcon className="size-[18px]" strokeWidth={1.6} />
        </Tool>
        <Tool label="Podcast episode" onClick={() => audioInput.current?.click()} disabled={images.length > 0 || Boolean(video) || uploading > 0}>
          <AudioLines className="size-[18px]" strokeWidth={1.6} />
        </Tool>
        <span className="mx-1 h-6 w-px bg-border" aria-hidden />
        <Link href="/compose?kind=story" className={toolLink} title="A story: full screen, gone in 24 hours">
          <StoryMark className="size-[16px]" />
          <span className="max-sm:hidden">Story</span>
        </Link>
        <Link href="/write" className={toolLink} title="Write an essay">
          <EssayIcon className="size-[15px]" />
          <span className="max-sm:hidden">Essay</span>
        </Link>
        <span className="flex-1" />
        <CountRing used={body.length} />
        <span className="text-[12px] text-muted-foreground max-sm:hidden">⌘↵</span>
        <Button type="button" onClick={submit} disabled={!ready} className="max-w-[16rem] max-sm:hidden">
          <span className="truncate">{postLabel(groups, toGroup)}</span>
        </Button>
      </div>

      {trimming && (
        <VideoTrimmer
          file={trimming.file}
          initial={trimming.part}
          tooBig={trimming.file.size > VIDEO_LIMIT_MB * 1024 * 1024}
          onClose={() => setTrimming(null)}
          onDone={(clip, part) => {
            setTrimming(null);
            void stageVideo(clip, trimming.file, part);
          }}
        />
      )}

      {/* describe a photo */}
      {altImage && (
        <Sheet onClose={() => setAltFor(null)} label="Describe this photo">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={altImage.preview} alt="" className="max-h-[42vh] w-full rounded-(--r-media) object-contain" />
          <label htmlFor="alt" className="mt-4 block text-[13.5px] font-medium">
            Describe what&rsquo;s in the photo
          </label>
          <textarea
            id="alt"
            autoFocus
            rows={3}
            value={altImage.alt}
            onChange={(e) => setImages((prev) => prev.map((i) => (i.key === altImage.key ? { ...i, alt: e.target.value } : i)))}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                setAltFor(null);
              }
            }}
            placeholder="A snowy street seen from a kitchen window, early morning"
            className={`${fieldClass} mt-2 resize-none px-3.5 py-[11px]`}
          />
          <div className="mt-3 flex justify-end">
            <Button type="button" onClick={() => setAltFor(null)}>
              Done
            </Button>
          </div>
        </Sheet>
      )}

      {askWho && (
        <FirstAudience
          onClose={() => setAskWho(false)}
          onAnswer={(who) => {
            // the hidden fields have to carry the answer before the form goes
            flushSync(() => {
              setAudience(who);
              setAnswered(true);
              setAskWho(false);
            });
            formRef.current?.requestSubmit();
          }}
        />
      )}

      {/* the gentle check before posting */}
      {askAlt && (
        <Sheet onClose={() => setAskAlt(false)} label="Photos without a description">
          <p className="font-serif text-[21px] leading-snug">
            {missingAlt === 1 ? "One photo has no description." : `${missingAlt} photos have no description.`}
          </p>
          <p className="mt-1.5 text-[14px] text-muted-foreground">People who use screen readers hear the description instead of seeing the photo.</p>
          <div className="mt-5 flex justify-end gap-2">
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setAskAlt(false);
                confirmed.current = true;
                submit();
              }}
            >
              Post anyway
            </Button>
            <Button
              type="button"
              onClick={() => {
                setAskAlt(false);
                setAltFor(images.find((i) => !i.alt.trim())?.key ?? null);
              }}
            >
              Add now
            </Button>
          </div>
        </Sheet>
      )}
    </form>
  );
}

const toolLink =
  "flex h-9 items-center gap-1.5 rounded-lg px-2 text-[13.5px] font-medium text-ink-2 transition-colors hover:bg-muted hover:text-foreground";

function Tool({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className="flex size-9 items-center justify-center rounded-lg bg-tile text-highlight transition-colors hover:brightness-95 disabled:opacity-40"
    >
      {children}
    </button>
  );
}

/** How much of the 500 is used: a ring that fills, with a number only near the end. */
function CountRing({ used }: { used: number }) {
  if (used === 0) return null;
  const left = LIMIT - used;
  const r = 9;
  const c = 2 * Math.PI * r;
  const frac = Math.min(1, used / LIMIT);
  const over = left < 0;
  return (
    <span className="flex items-center gap-1.5" aria-label={`${left} characters left`}>
      {left <= 50 && <span className={`text-[12.5px] tabular-nums ${over ? "font-semibold text-destructive" : "text-muted-foreground"}`}>{left}</span>}
      <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden>
        <circle cx="11" cy="11" r={r} fill="none" stroke="var(--border)" strokeWidth="2.2" />
        <circle
          cx="11"
          cy="11"
          r={r}
          fill="none"
          stroke={over ? "var(--destructive)" : "var(--highlight)"}
          strokeWidth="2.2"
          strokeDasharray={`${frac * c} ${c}`}
          strokeLinecap="round"
          transform="rotate(-90 11 11)"
        />
      </svg>
    </span>
  );
}
