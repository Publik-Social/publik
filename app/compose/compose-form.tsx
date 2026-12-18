"use client";

import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { createPostAction } from "@/app/actions";

const KINDS = [
  { value: "note", label: "Note", hint: "A short thought. Universally readable." },
  { value: "photo", label: "Photo", hint: "1–4 images, each with alt text. Compressed in your browser before upload." },
  { value: "article", label: "Article", hint: "Longform. Lives on its own canonical URL." },
  { value: "video", label: "Video", hint: "Short clip + poster. Uploads land with the media pipeline." },
  { value: "story", label: "Story", hint: "Gone after 24 hours. Local-first; not federated." },
] as const;

type StagedImage = { id: string; alt: string; busy: boolean };

const LIMIT = 500;

/**
 * Brief §4: media is client-side compressed before upload — max 1600px,
 * JPEG q≈0.82 — then POSTed as binary to /api/media (no 1 MB action limit).
 * Un-decodable files (HEIC in some browsers) fall back to the raw file.
 */
async function compress(file: File): Promise<Blob> {
  const MAX = 1600;
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = Math.min(1, MAX / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("no canvas");
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.82));
    if (!blob) throw new Error("encode failed");
    return blob;
  } catch {
    return file; // graceful fallback: raw upload (20MB cap still applies)
  }
}

async function uploadOne(file: File): Promise<string | null> {
  const blob = await compress(file);
  const form = new FormData();
  form.append("file", new File([blob], "image.jpg", { type: blob.type === "image/jpeg" ? "image/jpeg" : file.type }));
  try {
    const res = await fetch("/api/media", { method: "POST", body: form });
    if (!res.ok) return null;
    const json = (await res.json()) as { id?: string };
    return json.id ?? null;
  } catch {
    return null;
  }
}

export default function ComposeForm() {
  const [kind, setKind] = useState<string>("note");
  const [body, setBody] = useState("");
  const [images, setImages] = useState<StagedImage[]>([]);
  const [uploading, setUploading] = useState(0);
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

  const setAlt = (id: string, alt: string) =>
    setImages((prev) => prev.map((img) => (img.id === id ? { ...img, alt } : img)));

  const removeImage = async (id: string) => {
    setImages((prev) => prev.filter((img) => img.id !== id));
    await fetch(`/api/media/${id}`, { method: "DELETE" }).catch(() => {});
  };

  return (
    <form
      ref={formRef}
      action={createPostAction}
      className="flex flex-col gap-6"
      onSubmit={() => {
        const holder = formRef.current?.querySelector<HTMLInputElement>("input[name=media]");
        if (holder) {
          holder.value = JSON.stringify(images.map((img) => ({ id: img.id, alt_text: img.alt })));
        }
      }}
    >
      <input type="hidden" name="media" defaultValue="[]" />
      <input type="hidden" name="kind" value={kind} />

      <div className="grid gap-2">
        <Label htmlFor="format">Format</Label>
        <Select value={kind} onValueChange={setKind}>
          <SelectTrigger id="format" className="w-48">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {KINDS.map((k) => (
              <SelectItem key={k.value} value={k.value}>
                {k.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <p className="text-xs text-muted-foreground">{hint}</p>
      </div>

      {kind === "article" && (
        <div className="grid gap-4 border p-4">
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
            <div key={img.id} className="grid gap-2 border p-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/api/media/${img.id}`} alt="" className="h-24 w-24 border object-cover" />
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
            <p className="text-xs">Some images have no alt text — please describe them.</p>
          )}
        </div>
      )}

      <div className="flex items-center gap-3">
        <Button type="submit" disabled={uploading > 0}>
          Publish
        </Button>
        <span className="text-xs text-muted-foreground">
          {kind === "story" ? "local-only, gone in 24h" : "publishes + federates to followers"}
        </span>
      </div>
    </form>
  );
}
