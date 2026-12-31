"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { setGroupCoverAction } from "@/app/groups/actions";
import { GroupCover } from "@/app/groups/ui";
import { PaperCanvas } from "@/components/events/paper-canvas";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { compress } from "@/lib/compress-image";
import { GROUP_KINDS, PAPERS, paperPicture, WORDS_MAX, type Paper, type PaperKind } from "@/lib/events/paper";

/** Covers are wide (about 640 px across on the page, 2x for retina). */
const COVER_MAX_PX = 1600;
const IMAGE_MAX_MB = 20; // the server's upload cap
/** A group has no date: its picture always has words. */
const NO_DATE = { day: "", month: "" };

/**
 * The group's cover: a photo, or a paper picture with her own words on it
 * (lib/events/paper), or without either its name in large letters. A photo is
 * saved as soon as it's picked; a paper picture once she's written its words.
 * Members' apps get it too.
 */
export function CoverPicker({ groupId, name, cover, paper }: { groupId: string; name: string; cover: string | null; /** what the cover was drawn from */ paper: Paper | null }) {
  const router = useRouter();
  const file = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<"upload" | "paper" | "remove" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [kind, setKind] = useState<PaperKind | null>(paper?.kind ?? null);
  const [words, setWords] = useState(paper?.words || name.slice(0, WORDS_MAX));
  const photo = cover != null && !paper;
  const drawn: Paper | null = kind && { kind, words: words.trim() || name.slice(0, WORDS_MAX) };
  const changed = kind !== (paper?.kind ?? null) || (drawn != null && drawn.words !== paper?.words);

  const upload = async (picture: File, from?: Paper) => {
    const form = new FormData();
    form.append("file", picture);
    const res = await fetch("/api/media", { method: "POST", body: form });
    if (!res.ok) throw new Error(((await res.json().catch(() => ({}))) as { error?: string }).error ?? "The upload didn’t work. Try again.");
    const { id } = (await res.json()) as { id: string };
    const saved = await setGroupCoverAction(groupId, id, from);
    if (!saved.ok) throw new Error("That picture couldn’t be used. Try another.");
  };
  const act = async (what: NonNullable<typeof busy>, work: () => Promise<unknown>) => {
    setError(null);
    setBusy(what);
    try {
      await work();
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const pick = (f: File | undefined | null) => {
    setError(null);
    if (!f) return;
    if (!f.type.startsWith("image/")) return setError("That isn’t a picture.");
    if (f.size > IMAGE_MAX_MB * 1024 * 1024) return setError(`That picture is ${Math.round(f.size / 1024 / 1024)} MB. The most is ${IMAGE_MAX_MB} MB.`);
    void act("upload", async () => {
      const blob = await compress(f, COVER_MAX_PX);
      await upload(new File([blob], "cover.jpg", { type: blob.type || "image/jpeg" }));
      setKind(null);
    });
  };
  const savePaper = () => act("paper", async () => (drawn ? upload(await paperPicture(drawn, NO_DATE, true), drawn) : setGroupCoverAction(groupId, null)));

  // the group got a new name: a picture that says the old one is drawn again
  const lastName = useRef(name);
  const renamed = useEffectEvent((was: string) => {
    if (words.trim() !== was.slice(0, WORDS_MAX)) return;
    setWords(name.slice(0, WORDS_MAX));
    if (paper?.words !== was.slice(0, WORDS_MAX)) return;
    const next = { kind: paper.kind, words: name.slice(0, WORDS_MAX) };
    void act("paper", async () => upload(await paperPicture(next, NO_DATE, true), next));
  });
  useEffect(() => {
    const was = lastName.current;
    lastName.current = name;
    if (was !== name) renamed(was);
  }, [name]);

  return (
    <div className="flex flex-col gap-3 pt-4">
      {drawn ? (
        <PaperCanvas paper={drawn} date={NO_DATE} wide className="block h-[150px] w-full rounded-(--r-media) sm:h-[200px]" />
      ) : (
        <GroupCover name={name} cover={photo ? cover : null} />
      )}
      {!photo && (
        <div role="radiogroup" aria-label="Cover" className="grid grid-cols-7 gap-2 sm:max-w-[480px]">
          {([null, ...GROUP_KINDS] as const).map((k) => (
            <label
              key={k ?? "name"}
              title={k ? PAPERS[k].name : "Only the name"}
              className={`relative aspect-square cursor-pointer overflow-hidden rounded-[12px] ring-offset-2 ring-offset-background has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50 ${kind === k ? "ring-2 ring-foreground" : ""}`}
            >
              <input
                type="radio"
                name="group-paper"
                aria-label={k ? PAPERS[k].name : "Only the name"}
                checked={kind === k}
                onChange={() => {
                  setError(null);
                  setKind(k);
                }}
                className="sr-only"
              />
              {k ? (
                <PaperCanvas paper={{ kind: k, words: "" }} date={NO_DATE} closer={1.2} className="block size-full" />
              ) : (
                <span className="flex size-full items-center justify-center bg-warm font-display text-[34px] leading-none text-foreground/25 italic" aria-hidden>
                  {name.trim()[0]}
                </span>
              )}
            </label>
          ))}
        </div>
      )}
      {drawn && (
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium">Words on the picture</span>
          <Input value={words} onChange={(e) => setWords(e.target.value)} maxLength={WORDS_MAX} autoComplete="off" />
        </label>
      )}
      <div>
        {!drawn && (
          <>
            <span className="block text-sm font-medium">Cover</span>
            <span className="mt-0.5 block text-xs text-muted-foreground">A wide picture at the top of the group&rsquo;s page. It&rsquo;s also what links to the group show.</span>
          </>
        )}
        <span className="mt-2 flex flex-wrap gap-2">
          {!photo && changed && (
            <Button type="button" size="sm" disabled={busy !== null} onClick={() => void savePaper()}>
              {busy === "paper" ? "Saving…" : "Save the cover"}
            </Button>
          )}
          <Button type="button" variant="secondary" size="sm" disabled={busy !== null} onClick={() => file.current?.click()}>
            {busy === "upload" ? "Uploading…" : photo ? "Change" : "Add a photo"}
          </Button>
          {photo && (
            <Button type="button" variant="ghost" size="sm" disabled={busy !== null} onClick={() => void act("remove", () => setGroupCoverAction(groupId, null))}>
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
          pick(e.target.files?.[0]);
          e.target.value = ""; // so the same file can be picked again
        }}
      />
    </div>
  );
}
