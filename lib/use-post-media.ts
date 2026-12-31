"use client";

import { useRef, useState } from "react";
import { compressImage, uploadImage, uploadOriginal } from "@/lib/upload-image";
import { makePoster, uploadVideo, VIDEO_LIMIT_MB } from "@/lib/video-poster";
import type { Range } from "@/lib/trim-video";

export type StagedImage = { key: string; file: File; id: string | null; preview: string; alt: string };
export type StagedVideo = {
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

export const MAX_PHOTOS = 4;
const newKey = () => Math.random().toString(36).slice(2);
const forget = (id: string | null | undefined) => {
  if (id) void fetch(`/api/media/${id}`, { method: "DELETE" }).catch(() => {});
};

/** The photos or the video in a post: uploading, describing, ordering and removing them. */
export function usePostMedia() {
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

  /** Whatever was picked, pasted or dropped, except sound. */
  const add = (files: File[]) => {
    const pics = files.filter((f) => f.type.startsWith("image/"));
    const clip = files.find((f) => f.type.startsWith("video/"));
    if (pics.length > 0) addPhotos(pics);
    if (pics.length > 0 && clip) setError("A post has photos or one video, not both. The photos are in.");
    else if (clip) addVideo(clip);
  };

  const removeImage = (key: string) => {
    const img = images.find((i) => i.key === key);
    removed.current.add(key);
    if (img?.id) originals.current.delete(img.id);
    setImages((prev) => prev.filter((i) => i.key !== key));
    forget(img?.id);
  };

  const removeVideo = () => {
    forget(video?.videoId);
    forget(video?.posterId);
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

  const describe = (key: string, alt: string) => setImages((prev) => prev.map((i) => (i.key === key ? { ...i, alt } : i)));

  /** Empty again. After posting the files belong to the post; otherwise they go. */
  const clear = (posted: boolean) => {
    for (const i of images) removed.current.add(i.key);
    if (!posted) {
      for (const i of images) forget(i.id);
      forget(video?.videoId);
      forget(video?.posterId);
    }
    setImages([]);
    setVideo(null);
    setTrimming(null);
    setPrintQuality(false);
    wantOriginals.current = false;
    originals.current.clear();
    setError(null);
  };

  const refs =
    video !== null
      ? [
          { id: video.videoId, width: video.width || undefined, height: video.height || undefined },
          { id: video.posterId },
        ].filter((m) => m.id)
      : images.filter((i) => i.id).map((i) => ({ id: i.id, alt_text: i.alt.trim() }));

  return {
    images,
    video,
    kind: video ? ("video" as const) : images.length > 0 ? ("photo" as const) : ("note" as const),
    any: images.length > 0 || video !== null,
    full: images.length >= MAX_PHOTOS || video !== null,
    ready: uploading === 0 && !(video && !video.videoId),
    uploading,
    refs,
    /** the files as she picked them */
    files: video ? [video.source] : images.map((i) => i.file),
    missingAlt: images.filter((i) => !i.alt.trim()).length,
    originalMB: Math.max(1, Math.round(images.reduce((sum, i) => sum + i.file.size, 0) / 1024 / 1024)),
    printQuality,
    togglePrintQuality,
    error,
    setError,
    add,
    describe,
    moveImage,
    removeImage,
    removeVideo,
    clear,
    trimming,
    setTrimming,
    stageVideo,
  };
}
export type PostMedia = ReturnType<typeof usePostMedia>;
