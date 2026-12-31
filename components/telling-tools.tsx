"use client";

import { useEffect, useRef, useState } from "react";
import { CopyLink } from "@/components/copy-link";
import { drawPicture, HEIGHT, SAYS, WIDTH, type Look } from "@/components/telling-picture";
import { Button } from "@/components/ui/button";

/** Ready-made words she can change before copying. Each kind keeps her changes while the page is open. */
export function TellingNotes({ notes }: { notes: { label: string; text: string }[] }) {
  const [texts, setTexts] = useState(notes.map((n) => n.text));
  const [at, setAt] = useState(0);
  return (
    <div className="flex flex-col gap-3 pt-4">
      <div role="group" aria-label="Which note" className="flex w-fit gap-0.5 rounded-lg bg-muted p-1">
        {notes.map((n, i) => (
          <button
            key={n.label}
            type="button"
            aria-pressed={at === i}
            onClick={() => setAt(i)}
            className={`h-8 rounded-md px-3 text-[13.5px] font-medium transition-colors ${
              at === i ? "bg-background text-foreground shadow-sm ring-1 ring-border" : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {n.label}
          </button>
        ))}
      </div>
      <div className="rounded-(--r-media) border bg-card transition-colors focus-within:border-highlight">
        <textarea
          aria-label={`Your note: ${notes[at].label}`}
          value={texts[at]}
          onChange={(e) => setTexts(texts.map((t, i) => (i === at ? e.target.value : t)))}
          className="field-sizing-content block min-h-28 w-full resize-none bg-transparent px-5 pt-4 pb-2 font-serif text-[18px] leading-normal outline-none"
        />
        <div className="flex items-center justify-between gap-3 pr-3 pb-3 pl-5">
          <span className="text-xs text-muted-foreground">Change it so it sounds like you.</span>
          <CopyLink key={at} link={texts[at]} label="Copy" />
        </div>
      </div>
    </div>
  );
}

type Photo = { src: string; alt: string };

const isTouch = () => window.matchMedia("(pointer: coarse)").matches;

/** The picture for a story: three looks, drawn here in the browser, and saved as an image. */
export function TellingPicture({ site, code, avatar, photos }: { site: string; code: boolean[][]; avatar: string | null; photos: Photo[] }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [look, setLook] = useState<Look>("paper");
  const [say, setSay] = useState(0);
  const { headline, line } = SAYS[say];
  const [photo, setPhoto] = useState(photos[0]?.src ?? null);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    if (canvas.current) {
      drawPicture(canvas.current, { look, site, code, avatar, photo, headline, line }, () => current).then((whole) => {
        if (current) setProblem(whole ? null : "One of your pictures couldn’t be loaded. Choose another look, or reload the page.");
      });
    }
    return () => {
      current = false;
    };
  }, [look, site, code, avatar, photo, headline, line]);

  const save = () => {
    canvas.current?.toBlob(async (blob) => {
      if (!blob) return setProblem("The picture couldn’t be saved. Try again.");
      const file = new File([blob], "ive-moved.png", { type: "image/png" });
      // on a phone the share sheet puts it in Photos or straight into an app; a download would land in Files
      if (isTouch() && navigator.canShare?.({ files: [file] })) {
        try {
          return await navigator.share({ files: [file] });
        } catch (error) {
          if (error instanceof DOMException && error.name === "AbortError") return;
        }
      }
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = file.name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
    }, "image/png");
  };

  const looks: { key: Look; label: string; swatch: React.CSSProperties }[] = [
    { key: "paper", label: "Paper", swatch: { background: "#FAF8F4" } },
    { key: "warm", label: "Warm", swatch: { background: "#F7E7DC" } },
    ...(photo ? [{ key: "photo" as const, label: "One of your photos", swatch: { backgroundImage: `url("${photo}")` } }] : []),
  ];

  return (
    <div className="grid gap-6 pt-5 sm:grid-cols-[250px_1fr] sm:items-center sm:gap-7">
      <canvas
        ref={canvas}
        width={WIDTH}
        height={HEIGHT}
        role="img"
        aria-label={`${headline} ${line} ${site}, with a code to scan.`}
        className="mx-auto aspect-[9/16] w-full max-w-[250px] rounded-(--r-media) bg-muted ring-1 ring-border"
      />
      <div>
        <div role="group" aria-label="What it says" className="mb-5 flex w-fit gap-0.5 rounded-lg bg-muted p-1">
          {SAYS.map((x, i) => (
            <button key={x.label} type="button" aria-pressed={say === i} onClick={() => setSay(i)} className={`h-8 rounded-md px-3 text-[13.5px] font-medium transition-colors ${say === i ? "bg-background text-foreground shadow-sm ring-1 ring-border" : "text-muted-foreground hover:text-foreground"}`}>
              {x.label}
            </button>
          ))}
        </div>
        <div role="group" aria-label="Look" className="grid gap-2">
          {looks.map((l) => (
            <button
              key={l.key}
              type="button"
              aria-pressed={look === l.key}
              onClick={() => setLook(l.key)}
              className={`flex min-h-14 items-center gap-3 rounded-xl border bg-card px-3 py-2 text-left text-sm font-medium transition-[border-color,box-shadow] ${
                look === l.key ? "border-foreground ring-1 ring-foreground" : "hover:border-field-border-hover"
              }`}
            >
              <span aria-hidden style={l.swatch} className="h-9 w-[26px] shrink-0 rounded-md bg-cover bg-center ring-1 ring-black/10" />
              {l.label}
            </button>
          ))}
        </div>
        {look === "photo" && photos.length > 1 && (
          <div role="group" aria-label="Which photo" className="mt-3 grid grid-cols-6 gap-1.5">
            {photos.map((p, i) => (
              <button
                key={p.src}
                type="button"
                aria-label={p.alt || `Photo ${i + 1}`}
                aria-pressed={photo === p.src}
                onClick={() => setPhoto(p.src)}
                style={{ backgroundImage: `url("${p.src}")` }}
                className={`aspect-square rounded-lg bg-cover bg-center ${photo === p.src ? "ring-2 ring-foreground ring-offset-2 ring-offset-background" : ""}`}
              />
            ))}
          </div>
        )}
        <Button type="button" onClick={save} className="mt-4">
          Save picture
        </Button>
        {problem && (
          <p role="alert" className="mt-3 text-xs text-destructive">
            {problem}
          </p>
        )}
        <p className="mt-3 max-w-[360px] text-xs text-muted-foreground">
          Your address is written out, so it works even where links don&rsquo;t. The top and bottom are left empty for Instagram&rsquo;s own buttons.
        </p>
      </div>
    </div>
  );
}
