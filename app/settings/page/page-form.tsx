"use client";

import { useRef, useState } from "react";
import { ActorAvatar } from "@/components/actor-avatar";
import { CopyLink } from "@/components/copy-link";
import { Card, Section } from "@/components/setting-parts";
import { SaveBar } from "@/components/setting-controls";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { updateProfileAction } from "@/app/actions";

const BIO_LIMIT = 500;
const NAME_LIMIT = 80;
/** Shown at 96 px at most, so compressed harder than photo posts. */
const AVATAR_MAX_PX = 800;
/** Headers are wide (shown about 600 px across, 2x for retina). */
const HEADER_MAX_PX = 1500;
const IMAGE_MAX_MB = 20; // the server's upload cap
const LINKS = 4;
const LINK_IDEAS = [
  ["Website", "example.com"],
  ["Pronouns", "they/them"],
  ["Bluesky", "bsky.app/profile/…"],
  ["Location", "Lisbon"],
];

type Saved = { name: string; tagline: string; bio: string; avatarUrl: string | null; headerUrl: string | null; fields: { name: string; value: string }[] };

type Edit =
  | { state: "initial" } // keep the saved picture
  | { state: "removed" } // no picture at all
  | { state: "staged"; id: string; url: string }; // uploaded, not saved yet

/**
 * A picture that is compressed and turned the right way up in the browser,
 * then staged through /api/media. Save hands its id to updateProfileAction.
 */
function usePicture(savedUrl: string | null, maxPx: number, filename: string) {
  const [edit, setEdit] = useState<Edit>({ state: "initial" });
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const drop = async () => {
    if (edit.state === "staged") await fetch(`/api/media/${edit.id}`, { method: "DELETE" }).catch(() => {});
  };
  const pick = async (file: File | undefined | null) => {
    setError(null);
    if (!file) return;
    if (!file.type.startsWith("image/")) return setError("That isn’t a picture.");
    if (file.size > IMAGE_MAX_MB * 1024 * 1024) return setError(`That picture is ${Math.round(file.size / 1024 / 1024)} MB. The most is ${IMAGE_MAX_MB} MB.`);
    setUploading(true);
    try {
      const blob = await compress(file, maxPx);
      const form = new FormData();
      form.append("file", new File([blob], filename, { type: blob.type || "image/jpeg" }));
      const res = await fetch("/api/media", { method: "POST", body: form });
      if (!res.ok) throw new Error(((await res.json().catch(() => ({}))) as { error?: string }).error ?? "The upload didn’t work. Try again.");
      const { id } = (await res.json()) as { id: string };
      await drop();
      setEdit({ state: "staged", id, url: `/api/media/${id}` });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setUploading(false);
    }
  };
  const clear = async (to: "removed" | "initial") => {
    setError(null);
    await drop();
    setEdit({ state: savedUrl || to === "initial" ? to : "initial" });
  };
  const src = edit.state === "staged" ? edit.url : edit.state === "initial" ? savedUrl : null;
  return { src, edit, uploading, error, pick, clear, changed: edit.state !== "initial" };
}

/** Name, pictures, bio and links. Nothing is saved until Save in the bar that comes up. */
export function PageForm({ saved, handle }: { saved: Saved; handle: string }) {
  const [name, setName] = useState(saved.name);
  const [tagline, setTagline] = useState(saved.tagline);
  const [bio, setBio] = useState(saved.bio);
  const savedLinks = () => Array.from({ length: LINKS }, (_, i) => saved.fields[i] ?? { name: "", value: "" });
  const [links, setLinks] = useState(savedLinks);
  const [shown, setShown] = useState(Math.max(1, saved.fields.length));
  const avatar = usePicture(saved.avatarUrl, AVATAR_MAX_PX, "avatar.jpg");
  const header = usePicture(saved.headerUrl, HEADER_MAX_PX, "header.jpg");
  const dirty =
    name !== saved.name || tagline !== saved.tagline || bio !== saved.bio || avatar.changed || header.changed || JSON.stringify(links) !== JSON.stringify(savedLinks());

  const discard = () => {
    setName(saved.name);
    setTagline(saved.tagline);
    setBio(saved.bio);
    setLinks(savedLinks());
    setShown(Math.max(1, saved.fields.length));
    void avatar.clear("initial");
    void header.clear("initial");
  };

  return (
    <form action={updateProfileAction} className="flex flex-col gap-10">
      {([["avatar", avatar], ["header", header]] as const).map(([key, p]) => (
        <span key={key} hidden>
          <input type="hidden" name={`${key}_id`} value={p.edit.state === "staged" ? p.edit.id : ""} />
          <input type="hidden" name={`${key}_remove`} value={p.edit.state === "removed" ? "1" : ""} />
        </span>
      ))}

      <Section title="Pictures">
        <div className="flex flex-col gap-3 border-b py-4">
          <div className="aspect-[3/1] w-full overflow-hidden rounded-(--r-media) bg-muted">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {header.src && <img src={header.src} alt="Your header" className="size-full object-cover" />}
          </div>
          <Picture picture={header} title="Header" help="A wide picture at the top of your page." add="Add a header" />
        </div>
        <div className="flex items-center gap-4 py-4">
          <span className="shrink-0">
            <ActorAvatar src={avatar.src} name={name || undefined} handle={handle} size={84} />
          </span>
          <Picture picture={avatar} title="Your photo" help="Shown as an arch, so keep the face near the top." add="Add a photo" />
        </div>
      </Section>

      <Section title="About you">
        <div className="flex flex-col gap-5 pt-4">
          <div className="grid gap-1.5">
            <Label htmlFor="name">Name</Label>
            <Input id="name" name="name" placeholder="Your name" value={name} maxLength={NAME_LIMIT} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="tagline">Line above your name</Label>
            <Input id="tagline" name="tagline" placeholder="Writer · Lisbon" value={tagline} maxLength={60} onChange={(e) => setTagline(e.target.value)} />
            <p className="text-xs text-muted-foreground">Like what you do and where. Leave it empty to skip it.</p>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="bio">Bio</Label>
            <Textarea id="bio" name="bio" rows={3} placeholder="A line or two about you and what you post here." value={bio} maxLength={BIO_LIMIT} onChange={(e) => setBio(e.target.value)} />
            {bio.length > BIO_LIMIT - 100 && (
              <p className={`text-xs ${bio.length >= BIO_LIMIT ? "text-destructive" : "text-muted-foreground"}`}>{BIO_LIMIT - bio.length} characters left</p>
            )}
          </div>
          <Card className="flex items-center gap-3 py-3">
            <span className="min-w-0 flex-1">
              <span className="block text-xs text-muted-foreground">Your address, for people who follow you from other apps</span>
              <span className="mt-0.5 block font-mono text-[13px] break-all select-all">{handle}</span>
            </span>
            <CopyLink link={handle} label="Copy" variant="secondary" />
          </Card>
        </div>
      </Section>

      <Section title="Links">
        <div className="flex flex-col gap-2 pt-4">
          {links.map((link, i) => (
            <div key={i} hidden={i >= shown} className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-2 [[hidden]]:hidden">
              {(["name", "value"] as const).map((part, at) => (
                <Input
                  key={part}
                  name={`field_${part}_${i}`}
                  placeholder={LINK_IDEAS[i][at]}
                  value={link[part]}
                  maxLength={part === "name" ? 40 : 200}
                  aria-label={part === "name" ? `Link ${i + 1}, name` : `Link ${i + 1}, address or words`}
                  onChange={(e) => setLinks((all) => all.map((x, j) => (j === i ? { ...x, [part]: e.target.value } : x)))}
                />
              ))}
            </div>
          ))}
          <p className="text-xs text-muted-foreground">Addresses become links. If your website links back to your page, Mastodon shows it as verified.</p>
          {shown < LINKS && (
            <Button type="button" variant="secondary" size="sm" className="mt-1 w-fit" onClick={() => setShown(shown + 1)}>
              Add a link
            </Button>
          )}
        </div>
      </Section>

      {dirty && <SaveBar onDiscard={discard} blocked={avatar.uploading || header.uploading} />}
    </form>
  );
}

function Picture({ picture, title, help, add }: { picture: ReturnType<typeof usePicture>; title: string; help: string; add: string }) {
  const file = useRef<HTMLInputElement>(null);
  return (
    <div className="min-w-0">
      <span className="block text-sm font-medium">{title}</span>
      <span className="mt-0.5 block text-xs text-muted-foreground">{help}</span>
      <span className="mt-2 flex flex-wrap gap-2">
        <Button type="button" variant="secondary" size="sm" disabled={picture.uploading} onClick={() => file.current?.click()}>
          {picture.uploading ? "Uploading…" : picture.src ? "Change" : add}
        </Button>
        {picture.src && !picture.uploading && (
          <Button type="button" variant="ghost" size="sm" onClick={() => void picture.clear("removed")}>
            Remove
          </Button>
        )}
      </span>
      {picture.error && (
        <span role="alert" className="mt-1.5 block text-xs font-medium text-destructive">
          {picture.error}
        </span>
      )}
      <input
        ref={file}
        type="file"
        accept="image/*"
        aria-label={title}
        className="sr-only"
        tabIndex={-1}
        onChange={(e) => {
          void picture.pick(e.target.files?.[0]);
          e.target.value = ""; // so the same file can be picked again
        }}
      />
    </div>
  );
}

/** The right way up, no larger than it's shown, as JPEG (compose-form has the 1600px one). */
async function compress(file: File, maxPx: number): Promise<Blob> {
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = Math.min(1, maxPx / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("no canvas");
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
    if (!blob) throw new Error("encode failed");
    return blob;
  } catch {
    return file; // upload it as it is (the server's cap still applies)
  }
}
