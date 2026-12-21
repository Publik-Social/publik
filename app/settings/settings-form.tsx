"use client";

import { useRef, useState } from "react";
import { Camera, ImageIcon, UserRound, X } from "lucide-react";
import { LANGUAGES, languageName } from "@/lib/language-list";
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
/** Headers are wide (shown ~600 px across, 2x for retina). */
const HEADER_MAX_PX = 1500;
const FIELDS = 4;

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
  initialTagline,
  initialBio,
  initialAvatarUrl,
  initialHeaderUrl = null,
  initialFields = [],
  initialLocked = false,
  initialAudience = "private",
  initialShowSensitive = false,
  initialReadLanguages = [],
  pendingRequests = 0,
  handle,
  justSaved,
  avatarError,
  headerError,
}: {
  initialName: string;
  initialTagline: string;
  initialBio: string;
  initialAvatarUrl: string | null;
  initialHeaderUrl?: string | null;
  initialFields?: { name: string; value: string }[];
  /** "Approve new followers" is on */
  initialLocked?: boolean;
  /** who new posts go to unless she picks otherwise in the composer */
  initialAudience?: "public" | "private";
  /** "Show sensitive posts" is on */
  initialShowSensitive?: boolean;
  /** the languages she reads; empty = every language shows */
  initialReadLanguages?: string[];
  /** follow requests waiting — turning approval off accepts them */
  pendingRequests?: number;
  /** the action rejected the staged header media */
  headerError?: boolean;
  handle: string;
  /** the action redirected back after a save */
  justSaved?: boolean;
  /** the action rejected the staged avatar media */
  avatarError?: boolean;
}) {
  const [name, setName] = useState(initialName);
  const [tagline, setTagline] = useState(initialTagline);
  const [bio, setBio] = useState(initialBio);
  const [avatar, setAvatar] = useState<AvatarEdit>({ state: "initial" });
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const headerFileRef = useRef<HTMLInputElement>(null);
  const [header, setHeader] = useState<AvatarEdit>({ state: "initial" });
  const [headerUploading, setHeaderUploading] = useState(false);
  const [headerUploadError, setHeaderUploadError] = useState<string | null>(null);
  const blankFields = () =>
    Array.from({ length: FIELDS }, (_, i) => ({ name: initialFields[i]?.name ?? "", value: initialFields[i]?.value ?? "" }));
  const [fields, setFields] = useState(blankFields);
  const [locked, setLocked] = useState(initialLocked);
  const [audience, setAudience] = useState(initialAudience);
  const [sensitive, setSensitive] = useState(initialShowSensitive);
  const [reading, setReading] = useState<string[]>(initialReadLanguages);
  const approving = locked;
  const wasApproving = initialLocked;
  const fieldsChanged = JSON.stringify(fields) !== JSON.stringify(blankFields());
  const headerSrc: string | null =
    header.state === "staged" ? header.url : header.state === "initial" ? initialHeaderUrl : null;

  const pickHeader = async (file: File | undefined | null) => {
    setHeaderUploadError(null);
    if (!file) return;
    if (!file.type.startsWith("image/")) return setHeaderUploadError("Headers are images.");
    if (file.size > AVATAR_MAX_MB * 1024 * 1024) {
      return setHeaderUploadError(`That image is ${Math.round(file.size / 1024 / 1024)} MB — the cap is ${AVATAR_MAX_MB} MB.`);
    }
    setHeaderUploading(true);
    try {
      const blob = await compressAvatar(file, HEADER_MAX_PX);
      const form = new FormData();
      form.append("file", new File([blob], "header.jpg", { type: blob.type || "image/jpeg" }));
      const res = await fetch("/api/media", { method: "POST", body: form });
      if (!res.ok) throw new Error(((await res.json().catch(() => ({}))) as { error?: string }).error ?? "upload failed");
      const { id } = (await res.json()) as { id: string };
      if (header.state === "staged") await fetch(`/api/media/${header.id}`, { method: "DELETE" }).catch(() => {});
      setHeader({ state: "staged", id, url: `/api/media/${id}` });
    } catch (e) {
      setHeaderUploadError(String(e instanceof Error ? e.message : e));
    } finally {
      setHeaderUploading(false);
    }
  };

  const clearHeader = async () => {
    setHeaderUploadError(null);
    if (header.state === "staged") await fetch(`/api/media/${header.id}`, { method: "DELETE" }).catch(() => {});
    setHeader({ state: "removed" });
  };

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
      <input type="hidden" name="header_id" value={header.state === "staged" ? header.id : ""} />
      <input type="hidden" name="header_remove" value={header.state === "removed" ? "1" : ""} />

      <div className="grid gap-3">
        <Label>Header image</Label>
        <button
          type="button"
          onClick={() => headerFileRef.current?.click()}
          disabled={headerUploading}
          aria-label={headerSrc ? "Change header image" : "Upload a header image"}
          className="group relative aspect-[3/1] w-full overflow-hidden rounded-2xl bg-gradient-to-br from-primary/30 via-primary/10 to-accent ring-1 ring-border"
        >
          {headerSrc && (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img src={headerSrc} alt="" className="h-full w-full object-cover" />
          )}
          <span className="absolute inset-0 flex items-center justify-center gap-2 bg-black/0 text-sm font-medium text-white transition-colors group-hover:bg-black/40">
            <span className={`flex items-center gap-2 rounded-full bg-black/45 px-3 py-1.5 ${headerSrc ? "opacity-0 group-hover:opacity-100" : ""}`}>
              <ImageIcon className="size-4" /> {headerSrc ? "Replace" : "Add a header"}
            </span>
          </span>
        </button>
        <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
          {/* Anna, 2026-12-20: her own site shows no banner (it is the social-profile look); the image still federates */}
          <span>Shown on your profile in Mastodon and other fediverse apps, not on your own site. Wide images work best (3:1).</span>
          {header.state !== "initial" || initialHeaderUrl ? (
            header.state !== "removed" && (
              <button
                type="button"
                onClick={() => void clearHeader()}
                className="font-medium underline underline-offset-2 hover:text-foreground"
              >
                Remove header
              </button>
            )
          ) : null}
          {headerUploading && <span aria-live="polite">compressing & uploading…</span>}
          {headerUploadError && <span className="font-medium text-destructive">{headerUploadError}</span>}
          {headerError && !headerUploadError && (
            <span className="font-medium text-destructive">That header upload didn’t stick — try picking it again.</span>
          )}
        </div>
        <input
          ref={headerFileRef}
          type="file"
          accept="image/*"
          className="sr-only"
          onChange={(e) => {
            void pickHeader(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
      </div>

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
            <p>Square is best. It’s shown as an arch, so keep the face near the top.</p>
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
            placeholder="Your name"
            value={name}
            maxLength={NAME_LIMIT}
            onChange={(e) => setName(e.target.value)}
          />
          <p className="text-xs text-muted-foreground">Shown with every post and at the top of your page.</p>
        </div>
      </div>

      <div className="border-t pt-5">
        <div className="grid gap-2">
          <Label htmlFor="tagline">Line above your name</Label>
          <Input
            id="tagline"
            name="tagline"
            placeholder="Writer · Lisbon"
            value={tagline}
            maxLength={60}
            onChange={(e) => setTagline(e.target.value)}
          />
          <p className="text-xs text-muted-foreground">A few words on your page, like what you do and where. Leave it empty to skip it.</p>
        </div>
      </div>

      <div className="border-t pt-5">
        <div className="grid gap-2">
          <Label htmlFor="bio">Bio</Label>
          <Textarea
            id="bio"
            name="bio"
            rows={3}
            placeholder="A line or two about you and what you post here."
            value={bio}
            maxLength={BIO_LIMIT}
            onChange={(e) => setBio(e.target.value)}
          />
          <p className={`text-right text-xs ${bio.length >= BIO_LIMIT ? "text-destructive" : "text-muted-foreground"}`}>
            {bio.length} / {BIO_LIMIT}
          </p>
        </div>
      </div>

      <div className="border-t pt-5">
        <div className="grid gap-2">
          <Label>Links</Label>
          <p className="text-xs text-muted-foreground">
            Up to four, like Website · example.com or Pronouns · they/them. Addresses become links. A site that links back
            to your profile with <code className="rounded bg-muted px-1">rel=&quot;me&quot;</code> shows as verified on Mastodon.
          </p>
          <div className="grid gap-2">
            {fields.map((f, i) => (
              <div key={i} className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-2">
                <Input
                  name={`field_name_${i}`}
                  placeholder={["Website", "Pronouns", "Bluesky", "Location"][i]}
                  value={f.name}
                  maxLength={40}
                  aria-label={`Link ${i + 1} label`}
                  onChange={(e) => setFields((all) => all.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))}
                />
                <Input
                  name={`field_value_${i}`}
                  placeholder={["example.com", "they/them", "bsky.app/profile/…", "Lisbon"][i]}
                  value={f.value}
                  maxLength={200}
                  aria-label={`Link ${i + 1} value`}
                  onChange={(e) => setFields((all) => all.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)))}
                />
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="border-t pt-5">
        <div className="grid gap-3">
          <Label>Privacy</Label>
          <AudienceRow value={audience} onChange={setAudience} />
          <SwitchRow
            name="locked"
            checked={approving}
            onChange={setLocked}
            title="Approve new followers"
            description={
              approving && wasApproving && pendingRequests > 0
                ? `Follow requests wait in Activity until you accept or decline them. ${pendingRequests} waiting.`
                : !approving && wasApproving && pendingRequests > 0
                  ? `Saving will accept the ${pendingRequests} ${pendingRequests === 1 ? "request" : "requests"} waiting in Activity.`
                  : "Follow requests wait in Activity until you accept or decline them. People who already follow you stay."
            }
          />
          <SwitchRow
            name="show_sensitive"
            checked={sensitive}
            onChange={setSensitive}
            title="Show sensitive posts"
            description={
              sensitive
                ? "Posts with a content warning show in your feed, blurred until you tap Show."
                : "Posts with a content warning stay out of your feed. Replies and mentions to you still come through, folded."
            }
          />
          <ReadLanguagesRow value={reading} onChange={setReading} />
        </div>
      </div>

      <div className="flex items-center gap-3 border-t pt-5">
        <Button type="submit" disabled={uploading || headerUploading}>
          Save changes
        </Button>
        {justSaved ? (
          <span className="text-xs font-medium text-emerald-700 dark:text-emerald-300">Saved — live here and in your readers&rsquo; apps.</span>
        ) : (
          <span className="text-xs text-muted-foreground">
            {name !== initialName || tagline !== initialTagline || bio !== initialBio || avatar.state !== "initial" || header.state !== "initial" || fieldsChanged || locked !== initialLocked || audience !== initialAudience || reading.join() !== initialReadLanguages.join()
              ? "Unsaved edits"
              : " "}
          </span>
        )}
      </div>
    </form>
  );
}

/**
 * The languages she reads, as removable chips plus an "Add" list. Posts
 * labelled with any other language stay out of her feed; posts with no
 * label always show. They also come first in the composer's language list.
 */
function ReadLanguagesRow({ value, onChange }: { value: string[]; onChange: (codes: string[]) => void }) {
  const others = LANGUAGES.filter((l) => !value.includes(l.code)).sort((a, b) => a.english.localeCompare(b.english));
  return (
    <div className="rounded-2xl border px-4 py-3">
      <input type="hidden" name="read_languages" value={value.join(",")} />
      <span className="block text-sm font-medium">Languages I read</span>
      <span className="mt-0.5 block text-xs text-muted-foreground">
        {value.length === 0
          ? "Every language shows in your feed. Add the ones you read to hide the rest."
          : "Posts in other languages stay out of your feed. Posts that don't say their language always show. These come first when you pick a language for a post."}
      </span>
      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
        {value.map((code) => (
          <span key={code} className="flex h-8 items-center gap-1 rounded-lg bg-muted pr-1 pl-3 text-[13.5px] font-medium">
            {languageName(code)}
            <button
              type="button"
              aria-label={`Remove ${languageName(code)}`}
              onClick={() => onChange(value.filter((c) => c !== code))}
              className="flex size-6 items-center justify-center rounded-md text-muted-foreground hover:bg-background hover:text-foreground"
            >
              <X className="size-3.5" />
            </button>
          </span>
        ))}
        <label className="relative flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-tonal-edge bg-tonal px-3.5 text-[13.5px] font-medium text-ink-2 transition-colors hover:bg-tonal-hover hover:text-foreground has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/35">
          Add a language
          <select
            aria-label="Add a language you read"
            value=""
            onChange={(e) => e.target.value && onChange([...value, e.target.value])}
            className="absolute inset-0 cursor-pointer appearance-none opacity-0"
          >
            <option value="">Add a language</option>
            {others.map((l) => (
              <option key={l.code} value={l.code}>
                {l.name === l.english ? l.name : `${l.name} (${l.english})`}
              </option>
            ))}
          </select>
        </label>
      </div>
    </div>
  );
}

/** An on/off setting: a real checkbox (form value "1"), drawn as a switch. */
/** Who sees new posts: Followers or Everyone, as two options in one row. */
function AudienceRow({ value, onChange }: { value: "public" | "private"; onChange: (v: "public" | "private") => void }) {
  const option = (v: "public" | "private", label: string) => (
    <label
      className={`flex h-8 cursor-pointer items-center rounded-md px-3 text-[13.5px] font-medium transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring ${
        value === v ? "bg-background text-foreground shadow-sm ring-1 ring-border" : "text-muted-foreground hover:text-foreground"
      }`}
    >
      <input type="radio" name="audience" value={v} checked={value === v} onChange={() => onChange(v)} className="sr-only" />
      {label}
    </label>
  );
  return (
    <div className="flex items-start justify-between gap-4 rounded-2xl border px-4 py-3">
      <span className="min-w-0">
        <span className="block text-sm font-medium">Who sees new posts</span>
        <span className="mt-0.5 block text-xs text-muted-foreground">
          {value === "private"
            ? "Your followers only. Your website shows visitors just your header and bio, plus anything you make public."
            : "Everyone: your website and anyone who finds your posts."}{" "}
          You can still choose for a single post.
        </span>
      </span>
      <span role="radiogroup" aria-label="Who sees new posts" className="flex shrink-0 rounded-lg bg-muted p-0.5">
        {option("private", "Followers")}
        {option("public", "Everyone")}
      </span>
    </div>
  );
}

function SwitchRow({
  name,
  checked,
  disabled = false,
  onChange,
  title,
  description,
}: {
  name: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (on: boolean) => void;
  title: string;
  description: string;
}) {
  return (
    <label
      className={`flex items-start justify-between gap-4 rounded-2xl border px-4 py-3 transition-colors ${disabled ? "opacity-60" : "cursor-pointer hover:bg-muted/40"}`}
    >
      <span className="min-w-0">
        <span className="block text-sm font-medium">{title}</span>
        <span className="mt-0.5 block text-xs text-muted-foreground">{description}</span>
      </span>
      <input
        type="checkbox"
        role="switch"
        name={name}
        value="1"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        className="peer sr-only"
      />
      <span
        aria-hidden
        className="relative mt-0.5 h-6 w-10 shrink-0 rounded-full bg-muted-foreground/30 transition-colors peer-checked:bg-action peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-focus-visible:ring-offset-2 after:absolute after:top-0.5 after:left-0.5 after:size-5 after:rounded-full after:bg-white after:shadow after:transition-transform peer-checked:after:translate-x-4"
      />
    </label>
  );
}

/** Avatars only: rotate-aware, capped at 800px, JPEG q≈0.85 (see compose-form's 1600px variant). */
async function compressAvatar(file: File, maxPx = AVATAR_MAX_PX): Promise<Blob> {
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
    return file; // graceful fallback: raw upload (server cap still applies)
  }
}
