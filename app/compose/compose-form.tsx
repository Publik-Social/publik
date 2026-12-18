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
  { value: "photo", label: "Photo", hint: "1–4 images, each with alt text." },
  { value: "article", label: "Article", hint: "Longform. Lives on its own canonical URL." },
  { value: "video", label: "Video", hint: "Short clip + poster. Uploads land with the media pipeline." },
  { value: "story", label: "Story", hint: "Gone after 24 hours. Local-first; not federated." },
] as const;

type StagedImage = { dataUrl: string; mime: string; alt: string };

const LIMIT = 500;

export default function ComposeForm() {
  const [kind, setKind] = useState<string>("note");
  const [body, setBody] = useState("");
  const [images, setImages] = useState<StagedImage[]>([]);
  const formRef = useRef<HTMLFormElement>(null);
  const hint = KINDS.find((k) => k.value === kind)?.hint;

  const stageFiles = (files: FileList | null) => {
    if (!files) return;
    const room = 4 - images.length;
    Array.from(files).slice(0, room).forEach((file) => {
      if (!file.type.startsWith("image/")) return;
      const reader = new FileReader();
      reader.onload = () =>
        setImages((prev) =>
          prev.length >= 4
            ? prev
            : [...prev, { dataUrl: String(reader.result), mime: file.type, alt: "" }],
        );
      reader.readAsDataURL(file);
    });
  };

  const setAlt = (i: number, alt: string) =>
    setImages((prev) => prev.map((img, j) => (j === i ? { ...img, alt } : img)));

  return (
    <form
      ref={formRef}
      action={createPostAction}
      className="flex flex-col gap-6"
      onSubmit={() => {
        // Hidden inputs carry staged images (data URIs) to the server action.
        const holder = formRef.current?.querySelector<HTMLInputElement>("input[name=media]");
        if (holder) holder.value = JSON.stringify(images.map((img) => ({
          path: img.dataUrl,
          mime: img.mime,
          alt_text: img.alt,
          media_type: kind === "video" ? "video" : "image",
        })));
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
        <div className="grid gap-4 rounded-lg border p-4">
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
          className="font-serif text-[15px] leading-relaxed"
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
            onChange={(e) => stageFiles(e.target.files)}
          />
          {images.map((img, i) => (
            <div key={i} className="grid gap-2 rounded-lg border p-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={img.dataUrl} alt="" className="h-24 w-24 rounded object-cover" />
              <Input
                value={img.alt}
                onChange={(e) => setAlt(i, e.target.value)}
                placeholder={`Alt text for image ${i + 1}`}
                aria-label={`Alt text for image ${i + 1}`}
              />
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="w-fit text-muted-foreground"
                onClick={() => setImages((prev) => prev.filter((_, j) => j !== i))}
              >
                Remove image
              </Button>
            </div>
          ))}
          {images.length > 0 && images.some((img) => !img.alt) && (
            <p className="text-xs text-foreground font-medium">Some images have no alt text — please describe them.</p>
          )}
        </div>
      )}

      <div className="flex items-center gap-3">
        <Button type="submit">Publish</Button>
        <span className="text-xs text-muted-foreground">
          Spike: saves locally — federation delivery arrives in milestone 2.
        </span>
      </div>
    </form>
  );
}
