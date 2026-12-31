"use client";

import { Mic } from "lucide-react";
import { useEffect, useRef, useState, useTransition } from "react";
import { saveShowAction } from "@/app/actions";
import { LanguagePicker } from "@/components/language-picker";
import { SaveBar } from "@/components/setting-controls";
import { SwitchRow } from "@/components/switch-row";
import { Button } from "@/components/ui/button";
import { fieldClass, Input } from "@/components/ui/input";
import type { Show } from "@/lib/podcast";
import { PODCAST_CATEGORIES } from "@/lib/podcast-categories";
import { coverFromName, squareCover } from "@/lib/podcast-cover";
import { uploadImage } from "@/lib/upload-image";

const PROBLEM = {
  name: "Your podcast needs a name.",
  about: "Say in a sentence or two what it’s about. Apple and Spotify ask for it.",
  category: "Choose a category.",
  cover: "The cover didn’t come through. Try again, or choose another picture.",
};

/**
 * What podcast apps show about her podcast. Asked for just before the first
 * episode goes out (`brief`: only what can't be filled in for her), and all
 * of it in Manage, where a bar with Save comes up once something changes.
 */
export function ShowForm({
  show,
  author,
  brief = false,
  submitLabel = "Save",
  onSaved,
  myLanguages = [],
}: {
  show: Show | null;
  /** her name, on a cover made from the show's name */
  author: string;
  brief?: boolean;
  /** on the button of the brief form */
  submitLabel?: string;
  onSaved?: () => void;
  myLanguages?: string[];
}) {
  const [title, setTitle] = useState(show?.title ?? "");
  const [about, setAbout] = useState(show?.about ?? "");
  const [category, setCategory] = useState(show?.category ?? "");
  const [by, setBy] = useState(show?.author ?? author);
  const [language, setLanguage] = useState(show?.language ?? null);
  const [explicit, setExplicit] = useState(show?.explicit ?? false);
  /** a cover not saved yet, or null while the saved one stands */
  const [cover, setCover] = useState<{ blob: Blob; url: string; made: boolean; from: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [pending, start] = useTransition();
  const input = useRef<HTMLInputElement>(null);

  const made = cover ? cover.made : (show?.coverMade ?? true);
  const name = title.replace(/\s+/g, " ").trim();
  // without artwork of her own the cover is set from the name, and follows it
  const source = `${name}|${by.trim()}`;
  const stale = made && name !== "" && (cover ? cover.from !== source : !show || show.title !== name || show.author !== by.trim());
  useEffect(() => {
    if (!stale) return;
    let live = true;
    const t = setTimeout(() => {
      coverFromName(name, by.trim())
        .then((blob) => live && setCover({ blob, url: URL.createObjectURL(blob), made: true, from: source }))
        .catch(() => {});
    }, 250);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [stale, name, by, source]);

  const dirty =
    show != null &&
    (cover?.made === false || made !== show.coverMade || name !== show.title || about !== show.about || category !== show.category || by !== show.author || language !== show.language || explicit !== show.explicit);
  const discard = () => {
    setTitle(show?.title ?? "");
    setAbout(show?.about ?? "");
    setCategory(show?.category ?? "");
    setBy(show?.author ?? author);
    setLanguage(show?.language ?? null);
    setExplicit(show?.explicit ?? false);
    setCover(null);
    setError(null);
  };

  const pick = async (file: File) => {
    setError(null);
    setSaved(false);
    try {
      const blob = await squareCover(file);
      setCover({ blob, url: URL.createObjectURL(blob), made: false, from: "" });
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const save = () => {
    setError(null);
    setSaved(false);
    if (!name) return setError(PROBLEM.name);
    if (!about.trim()) return setError(PROBLEM.about);
    if (!category) return setError(PROBLEM.category);
    start(async () => {
      try {
        const fresh = stale ? { blob: await coverFromName(name, by.trim()), made: true } : cover;
        const coverId = fresh ? await uploadImage(fresh.blob, "cover.jpg") : show?.coverId;
        if (!coverId) return setError(PROBLEM.cover);
        const r = await saveShowAction({
          title: name,
          about,
          category,
          coverId,
          coverMade: fresh ? fresh.made : made,
          ...(!brief && { author: by, language, explicit }),
        });
        if (r.error) return setError(PROBLEM[r.error]);
        setCover(null);
        setSaved(true);
        onSaved?.();
      } catch (e) {
        setError(e instanceof Error ? e.message : "That didn’t save. Try again.");
      }
    });
  };

  const preview = cover?.url ?? (show ? `/api/media/${show.coverId}` : null);
  const label = "mb-1.5 block text-sm font-medium";
  return (
    <div className="flex flex-col gap-5">
      <div>
        <label htmlFor="show-name" className={label}>
          Name
        </label>
        <Input id="show-name" value={title} maxLength={100} onChange={(e) => setTitle(e.target.value)} placeholder="Rooms We Left" />
      </div>
      <div className="flex items-center gap-4">
        {preview ? (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img src={preview} alt="The podcast’s cover" className="size-[112px] shrink-0 rounded-(--r-media) object-cover ring-1 ring-border" />
        ) : (
          <span className="flex size-[112px] shrink-0 items-center justify-center rounded-(--r-media) bg-muted text-muted-foreground" aria-hidden>
            <Mic className="size-7" strokeWidth={1.4} />
          </span>
        )}
        <div>
          <Button type="button" variant="secondary" onClick={() => input.current?.click()}>
            {made ? "Use your own cover" : "Choose another"}
          </Button>
          <p className="mt-2 text-[13px] text-muted-foreground">
            {made ? "Until then, the cover is made from the name." : (
              <button type="button" className="font-medium text-foreground hover:underline" onClick={() => name && void coverFromName(name, by.trim()).then((blob) => setCover({ blob, url: URL.createObjectURL(blob), made: true, from: source }))}>
                Make one from the name instead
              </button>
            )}
          </p>
          <input
            ref={input}
            type="file"
            accept="image/*"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void pick(f);
              e.target.value = "";
            }}
          />
        </div>
      </div>
      <div>
        <label htmlFor="show-about" className={label}>
          What it’s about
        </label>
        <textarea
          id="show-about"
          value={about}
          maxLength={2000}
          rows={3}
          onChange={(e) => setAbout(e.target.value)}
          placeholder="Each guest describes one room they can’t go back to."
          className={`${fieldClass} resize-y px-3.5 py-[11px]`}
        />
      </div>
      <div>
        <label htmlFor="show-category" className={label}>
          Category
        </label>
        <select id="show-category" value={category} onChange={(e) => setCategory(e.target.value)} className={`${fieldClass} h-11 px-3`}>
          <option value="">Choose one</option>
          {Object.entries(PODCAST_CATEGORIES).map(([top, subs]) =>
            subs.length === 0 ? (
              <option key={top} value={top}>
                {top}
              </option>
            ) : (
              <optgroup key={top} label={top}>
                <option value={top}>{top}</option>
                {subs.map((sub) => (
                  <option key={sub} value={`${top} > ${sub}`}>
                    {sub}
                  </option>
                ))}
              </optgroup>
            ),
          )}
        </select>
      </div>
      {!brief && (
        <>
          <div>
            <label htmlFor="show-author" className={label}>
              By
            </label>
            <Input id="show-author" value={by} maxLength={100} onChange={(e) => setBy(e.target.value)} />
          </div>
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm font-medium">Language</span>
            <LanguagePicker value={language} onChange={setLanguage} mine={myLanguages} />
          </div>
          <SwitchRow
            name="explicit"
            plain
            checked={explicit}
            onChange={setExplicit}
            title="Not for children"
            description="Strong language or adult subjects. Podcast apps mark the show, and some countries leave it out."
          />
        </>
      )}
      {error && <p role="alert" className="text-[13.5px] font-medium text-destructive">{error}</p>}
      {brief ? (
        <Button type="button" onClick={save} disabled={pending} size="lg" className="w-full">
          {pending ? "Saving…" : submitLabel}
        </Button>
      ) : (
        dirty && <SaveBar onDiscard={discard} onSave={save} saving={pending} />
      )}
      {saved && !brief && !dirty && <p role="status" className="text-[13.5px] text-muted-foreground">Saved. Podcast apps pick it up the next time they look.</p>}
    </div>
  );
}
