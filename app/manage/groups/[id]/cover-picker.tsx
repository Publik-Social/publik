"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { setGroupCoverAction } from "@/app/groups/actions";
import { GroupCover } from "@/app/groups/ui";
import { Button } from "@/components/ui/button";
import { compress } from "@/lib/compress-image";

/** Covers are wide (about 640 px across on the page, 2x for retina). */
const COVER_MAX_PX = 1600;
const IMAGE_MAX_MB = 20; // the server's upload cap

/**
 * The group's cover photo. Picked, made smaller in the browser, uploaded,
 * and saved at once (members' apps get it too). Without one, the group
 * keeps its lettered cover.
 */
export function CoverPicker({ groupId, name, cover }: { groupId: string; name: string; cover: string | null }) {
  const router = useRouter();
  const file = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<"upload" | "remove" | null>(null);
  const [error, setError] = useState<string | null>(null);

  const pick = async (f: File | undefined | null) => {
    setError(null);
    if (!f) return;
    if (!f.type.startsWith("image/")) return setError("That isn’t a picture.");
    if (f.size > IMAGE_MAX_MB * 1024 * 1024) return setError(`That picture is ${Math.round(f.size / 1024 / 1024)} MB. The most is ${IMAGE_MAX_MB} MB.`);
    setBusy("upload");
    try {
      const blob = await compress(f, COVER_MAX_PX);
      const form = new FormData();
      form.append("file", new File([blob], "cover.jpg", { type: blob.type || "image/jpeg" }));
      const res = await fetch("/api/media", { method: "POST", body: form });
      if (!res.ok) throw new Error(((await res.json().catch(() => ({}))) as { error?: string }).error ?? "The upload didn’t work. Try again.");
      const { id } = (await res.json()) as { id: string };
      const saved = await setGroupCoverAction(groupId, id);
      if (!saved.ok) throw new Error("That picture couldn’t be used. Try another.");
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const remove = async () => {
    setError(null);
    setBusy("remove");
    try {
      await setGroupCoverAction(groupId, null);
      router.refresh();
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="flex flex-col gap-3 pt-4">
      <GroupCover name={name} cover={cover} />
      <div>
        <span className="block text-sm font-medium">Cover photo</span>
        <span className="mt-0.5 block text-xs text-muted-foreground">A wide picture at the top of the group&rsquo;s page. It&rsquo;s also what links to the group show.</span>
        <span className="mt-2 flex flex-wrap gap-2">
          <Button type="button" variant="secondary" size="sm" disabled={busy !== null} onClick={() => file.current?.click()}>
            {busy === "upload" ? "Uploading…" : cover ? "Change" : "Add a cover photo"}
          </Button>
          {cover && (
            <Button type="button" variant="ghost" size="sm" disabled={busy !== null} onClick={() => void remove()}>
              Remove
            </Button>
          )}
        </span>
        {error && (
          <span role="alert" className="mt-1.5 block text-xs font-medium text-destructive">
            {error}
          </span>
        )}
      </div>
      <input
        ref={file}
        type="file"
        accept="image/*"
        aria-label="Cover photo"
        className="sr-only"
        tabIndex={-1}
        onChange={(e) => {
          void pick(e.target.files?.[0]);
          e.target.value = ""; // so the same file can be picked again
        }}
      />
    </div>
  );
}
