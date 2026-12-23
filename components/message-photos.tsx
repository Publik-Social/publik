"use client";

import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { MediaIcon } from "@/components/icons";
import { compressImage, uploadImage } from "@/lib/upload-image";
import type { DirectPhoto } from "@/lib/direct";

const PHOTOS_MAX = 4; // mirrors lib/direct DIRECT_PHOTOS_MAX (server enforces it)

type Photo = { key: string; preview: string; id: string | null; alt: string; width: number | null; height: number | null };

const discard = (id: string | null) => {
  // an upload that isn't deleted now is swept after a day
  if (id) void fetch(`/api/media/${id}`, { method: "DELETE" }).catch(() => {});
};

/**
 * The photos going with a direct message. Each is made smaller in the
 * browser, which also takes out where it was taken, and uploads as soon as
 * it is picked.
 */
export function useMessagePhotos() {
  const [list, setList] = useState<Photo[]>([]);
  const [problem, setProblem] = useState<string | null>(null);
  // removed while still uploading: the finished upload is thrown away
  const kept = useRef(new Set<string>());
  const previews = useRef(new Set<string>());
  useEffect(() => {
    const urls = previews.current;
    return () => urls.forEach((u) => URL.revokeObjectURL(u));
  }, []);

  const forget = (p: Photo) => {
    kept.current.delete(p.key);
    previews.current.delete(p.preview);
    URL.revokeObjectURL(p.preview);
    setList((l) => l.filter((x) => x.key !== p.key));
  };

  const upload = async (photo: Photo, file: File) => {
    try {
      const small = await compressImage(file);
      const size = await createImageBitmap(small).catch(() => null);
      // not made smaller: this browser can't read it, and it would still say where it was taken
      if (!size || small === file) throw new Error("This browser can’t read that photo.");
      const id = await uploadImage(small);
      if (!id) throw new Error("A photo didn’t upload. Try again.");
      if (!kept.current.has(photo.key)) return discard(id);
      setList((l) => l.map((x) => (x.key === photo.key ? { ...x, id, width: size.width, height: size.height } : x)));
    } catch (e) {
      if (!kept.current.has(photo.key)) return;
      forget(photo);
      setProblem(e instanceof Error ? e.message : "A photo didn’t upload. Try again.");
    }
  };

  return {
    list,
    problem,
    full: list.length >= PHOTOS_MAX,
    uploading: list.some((p) => p.id == null),
    ready: list.every((p) => p.id != null),
    add(files: File[]) {
      const images = files.filter((f) => f.type.startsWith("image/"));
      const room = PHOTOS_MAX - list.length;
      setProblem(images.length > room ? `Up to ${PHOTOS_MAX} photos in a message.` : null);
      const added = images.slice(0, room).map((file) => {
        const photo: Photo = { key: crypto.randomUUID(), preview: URL.createObjectURL(file), id: null, alt: "", width: null, height: null };
        kept.current.add(photo.key);
        previews.current.add(photo.preview);
        return { photo, file };
      });
      setList((l) => [...l, ...added.map((a) => a.photo)]);
      for (const { photo, file } of added) void upload(photo, file);
    },
    remove(p: Photo) {
      forget(p);
      discard(p.id);
      setProblem(null);
    },
    describe(p: Photo, alt: string) {
      setList((l) => l.map((x) => (x.key === p.key ? { ...x, alt } : x)));
    },
    /** what goes to the server with the message */
    sending: (): DirectPhoto[] => list.flatMap((p) => (p.id ? [{ id: p.id, alt: p.alt, width: p.width, height: p.height }] : [])),
    /** sent: they belong to the message now */
    clear() {
      list.forEach(forget);
      setProblem(null);
    },
  };
}

type Photos = ReturnType<typeof useMessagePhotos>;

export function AddPhotos({ photos, disabled }: { photos: Photos; disabled: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <input
        ref={input}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={(e) => {
          photos.add([...(e.target.files ?? [])]);
          e.target.value = ""; // the same photo can be picked again
        }}
      />
      <button
        type="button"
        disabled={disabled || photos.full}
        onClick={() => input.current?.click()}
        aria-label="Add photos"
        title={photos.full ? `Up to ${PHOTOS_MAX} photos in a message` : "Add photos"}
        className="mr-auto flex size-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-40"
      >
        <MediaIcon className="size-[19px]" />
      </button>
    </>
  );
}

export function PhotoRows({ photos, disabled }: { photos: Photos; disabled: boolean }) {
  if (photos.list.length === 0) return null;
  return (
    <ul className="flex flex-col gap-2 px-3 pt-1 pb-2.5">
      {photos.list.map((p, i) => (
        <li key={p.key} className="flex items-center gap-2.5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={p.preview} alt="" className={`size-14 shrink-0 rounded-lg object-cover transition-opacity ${p.id ? "" : "animate-pulse opacity-50"}`} />
          <input
            value={p.alt}
            onChange={(e) => photos.describe(p, e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") e.preventDefault(); // not a way to send by accident
            }}
            disabled={disabled}
            maxLength={1500}
            placeholder="Describe the photo (optional)"
            aria-label={`Description of photo ${i + 1}`}
            className="h-9 min-w-0 flex-1 rounded-lg bg-muted/60 px-3 text-[16px] outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring/40 sm:text-[14px]"
          />
          <button
            type="button"
            disabled={disabled}
            onClick={() => photos.remove(p)}
            aria-label={`Remove photo ${i + 1}`}
            className="flex size-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <X className="size-4" />
          </button>
        </li>
      ))}
    </ul>
  );
}
