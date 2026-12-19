"use client";

import { useRef, useState } from "react";
import { Camera, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ActorAvatar } from "@/components/actor-avatar";
import { updateProfileAction } from "@/app/actions";

const BIO_LIMIT = 500;
const NAME_LIMIT = 80;
/** Avatars are shown at ≤ 96 px — compress harder than photo posts. */
const AVATAR_MAX_PX = 800;
const AVATAR_MAX_MB = 20; // the server's upload cap

type AvatarEdit =
  | { state: "initial" } // keep the saved avatar
  | { state: "removed" } // no avatar at all
  | { state: "staged"; id: string; url: string }; // uploaded, not yet saved

/**
 * The /settings form: avatar tile (tap to pick, tap ✕ to clear), display
 * name and bio. The avatar is compressed/rotated in the browser and staged
 * through /api/media before Save hands its id to updateProfileAction — the
 * same pipeline the composer uses, so no new upload surface exists.
 */
export default function SettingsForm({
  initialName,
  initialBio,
  initialAvatarUrl,
  handle,
  justSaved,
  avatarError,
}: {
  initialName: string;
  initialBio: string;
  initialAvatarUrl: string | null;
  handle: string;
  /** the action redirected back after a save */
  justSaved?: boolean;
  /** the action rejected the staged avatar media */
  avatarError?: boolean;
}) {
  const [name, setName] = useState(initialName);
  const [bio, setBio] = useState(initialBio);
  const [avatar, setAvatar] = useState<AvatarEdit>({ state: "initial" });
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const previewSrc: string | null =
    avatar.state === "staged" ? avatar.url : avatar.state === "initial" ? initialAvatarUrl : null;

  const pickAvatar = async (file: File | undefined | null) => {
    setUploadError(null);
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setUploadError("Avatars are images.");
      return;
    }
    if (file.size > AVATAR_MAX_MB * 1024 * 1024) {
      setUploadError(`That image is ${Math.round(file.size / 1024 / 1024)} MB — the cap is ${AVATAR_MAX_MB} MB.`);
      return;
    }
    setUploading(true);
    try {
      const blob = await compressAvatar(file);
      const form = new FormData();
      form.append("file", new File([blob], "avatar.jpg", { type: blob.type || "image/jpeg" }));
      const res = await fetch("/api/media", { method: "POST", body: form });
      if (!res.ok) {
        throw new Error(((await res.json().catch(() => ({}))) as { error?: string }).error ?? "upload failed");
      }
      const { id } = (await res.json()) as { id: string };
      setAvatar({ state: "staged", id, url: `/api/media/${id}` });
    } catch (e) {
      setUploadError(String(e instanceof Error ? e.message : e));
    } finally {
      setUploading(false);
    }
  };

  const clearAvatar = async () => {
    setUploadError(null);
    if (avatar.state === "staged") {
      await fetch(`/api/media/${avatar.id}`, { method: "DELETE" }).catch(() => {});
    }
    setAvatar({ state: "removed" });
  };

  return (
    <form action={updateProfileAction} className="flex flex-col gap-6">
      <input type="hidden" name="avatar_id" value={avatar.state === "staged" ? avatar.id : ""} />
      <input type="hidden" name="avatar_remove" value={avatar.state === "removed" ? "1" : ""} />

      <div className="grid gap-3">
        <Label>Avatar</Label>
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            disabled={uploading}
            aria-label={previewSrc ? "Change avatar image" : "Upload an avatar image"}
            title="Choose an image"
            className="group relative rounded-full transition active:scale-95"
          >
            <ActorAvatar src={previewSrc} name={name || undefined} handle={handle} size={84} />
            <span className="absolute inset-0 flex items-center justify-center rounded-full bg-black/45 opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
              <Camera className="size-6 text-white" strokeWidth={2} />
            </span>
          </button>
          <div className="grid gap-1.5 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1.5 text-foreground/80">
              <UserRound className="size-3.5" /> {previewSrc ? "Tap the photo to replace it." : "Tap to add a photo."}
            </span>
            <p>Square is best — it’s shown in a circle everywhere.</p>
            {avatar.state !== "initial" && (
              <button
                type="button"
                onClick={() => void clearAvatar()}
                className="w-fit font-medium text-muted-foreground underline underline-offset-2 hover:text-foreground"
              >
                Remove avatar
              </button>
            )}
            {uploading && <p aria-live="polite">compressing & uploading…</p>}
            {uploadError && <p className="font-medium text-destructive">{uploadError}</p>}
            {avatarError && !uploadError && (
              <p className="font-medium text-destructive">That avatar upload didn’t stick — try picking it again.</p>
            )}
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="sr-only"
            onChange={(e) => {
              void pickAvatar(e.target.files?.[0]);
              e.target.value = ""; // allow re-picking the same file later
            }}
          />
        </div>
      </div>

      <div className="border-t pt-5">
        <div className="grid gap-2">
          <Label htmlFor="name">Display name</Label>
          <Input
            id="name"
            name="name"
            placeholder="Anna Loverus"
            value={name}
            maxLength={NAME_LIMIT}
            onChange={(e) => setName(e.target.value)}
          />
          <p className="text-xs text-muted-foreground">Shown with every post and on your fediverse profile.</p>
        </div>
      </div>

      <div className="border-t pt-5">
        <div className="grid gap-2">
          <Label htmlFor="bio">Bio</Label>
          <Textarea
            id="bio"
            name="bio"
            rows={3}
            placeholder="Calm home on my own domain — notes, photos, essays."
            value={bio}
            maxLength={BIO_LIMIT}
            onChange={(e) => setBio(e.target.value)}
          />
          <p className={`text-right text-xs ${bio.length >= BIO_LIMIT ? "text-destructive" : "text-muted-foreground"}`}>
            {bio.length} / {BIO_LIMIT}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-3 border-t pt-5">
        <Button type="submit" className="h-10 px-6 font-semibold" disabled={uploading}>
          Save changes
        </Button>
        {justSaved ? (
          <span className="text-xs font-medium text-emerald-700 dark:text-emerald-300">Saved — live here and on the fediverse.</span>
        ) : (
          <span className="text-xs text-muted-foreground">
            {name !== initialName || bio !== initialBio || avatar.state !== "initial" ? "Unsaved edits" : " "}
          </span>
        )}
      </div>
    </form>
  );
}

/** Avatars only: rotate-aware, capped at 800px, JPEG q≈0.85 (see compose-form's 1600px variant). */
async function compressAvatar(file: File): Promise<Blob> {
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = Math.min(1, AVATAR_MAX_PX / Math.max(bitmap.width, bitmap.height));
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
    return file; // graceful fallback: raw upload (server cap still applies)
  }
}
