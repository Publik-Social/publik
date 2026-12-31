"use client";

import { useState } from "react";
import { compress } from "@/lib/compress-image";

/** Shown at 96 px at most, so compressed harder than photo posts. */
export const AVATAR_MAX_PX = 800;
const IMAGE_MAX_MB = 20; // the server's upload cap

type Edit =
  | { state: "initial" } // keep the saved picture
  | { state: "removed" } // no picture at all
  | { state: "staged"; id: string; url: string }; // uploaded, not saved yet

/**
 * A picture that is compressed and turned the right way up in the browser,
 * then staged through /api/media. Save hands its id to updateProfileAction.
 */
export function usePicture(savedUrl: string | null, maxPx: number, filename: string) {
  const [edit, setEdit] = useState<Edit>({ state: "initial" });
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fail = (words: string) => {
    setError(words);
    return false;
  };
  const drop = async () => {
    if (edit.state === "staged") await fetch(`/api/media/${edit.id}`, { method: "DELETE" }).catch(() => {});
  };
  /** true once a new picture is there */
  const pick = async (file: File | undefined | null): Promise<boolean> => {
    setError(null);
    if (!file) return false;
    if (!file.type.startsWith("image/")) return fail("That isn’t a picture.");
    if (file.size > IMAGE_MAX_MB * 1024 * 1024) return fail(`That picture is ${Math.round(file.size / 1024 / 1024)} MB. The most is ${IMAGE_MAX_MB} MB.`);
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
      return true;
    } catch (e) {
      return fail(e instanceof Error ? e.message : String(e));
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
