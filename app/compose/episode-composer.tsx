"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { createEpisodeAction } from "@/app/actions";
import { ActorAvatar } from "@/components/actor-avatar";
import { AudienceToggle } from "@/components/audience-toggle";
import { LanguagePicker } from "@/components/language-picker";
import { ShowForm } from "@/components/show-form";
import { Button } from "@/components/ui/button";
import { fieldClass, Input } from "@/components/ui/input";
import type { ComposerPodcast } from "@/lib/podcast";
import type { Visibility } from "@/lib/privacy";
import { formatLength, formatTime, parseTime } from "@/lib/time-code";
import { audioSeconds, uploadAudio } from "@/lib/upload-audio";
import { compressImage, uploadImage } from "@/lib/upload-image";
import { Sheet } from "@/components/sheet";

const QUOTE_MAX = 280;
const mb = (bytes: number) => Math.max(1, Math.round(bytes / 1024 / 1024));

/**
 * The composer once she has picked an audio file: a podcast episode. The
 * file goes up while she writes, and Publish can be pressed before it is
 * done. She chooses whether the post leads with a line from the episode or
 * a picture. A show without a name is asked for one just before its first
 * episode goes out.
 */
export function EpisodeComposer({
  file,
  onFile,
  onCancel,
  onPublished,
  notes: startNotes,
  podcast,
  defaultLanguage,
  myLanguages,
}: {
  file: File;
  onFile: (file: File) => void;
  onCancel: () => void;
  onPublished: () => void;
  /** what she had written before picking the file */
  notes: string;
  podcast: ComposerPodcast;
  defaultLanguage: string | null;
  myLanguages: string[];
}) {
  const router = useRouter();
  const audioInput = useRef<HTMLInputElement>(null);
  const pictureInput = useRef<HTMLInputElement>(null);
  const [sent, setSent] = useState(0);
  const [waiting, setWaiting] = useState(false);
  const [audioId, setAudioId] = useState<string | null>(null);
  const [refused, setRefused] = useState(false);
  const [seconds, setSeconds] = useState<number | null>(null);
  const [title, setTitle] = useState("");
  const [notes, setNotes] = useState(startNotes);
  const [lead, setLead] = useState(podcast.lead);
  const [quote, setQuote] = useState("");
  const [saidAt, setSaidAt] = useState("");
  const [picture, setPicture] = useState<{ id: string | null; preview: string; alt: string } | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  // a podcast is for everyone unless she says otherwise; the line above Publish says where it goes
  const [audience, setAudience] = useState<Visibility>("public");
  const [language, setLanguage] = useState(defaultLanguage);
  const [hasShow, setHasShow] = useState(podcast.show != null);
  const [naming, setNaming] = useState(false);
  /** she pressed Publish: it goes out once the file is up */
  const [queued, setQueued] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const stop = new AbortController();
    void audioSeconds(file).then((s) => !stop.signal.aborted && setSeconds(s));
    uploadAudio(file, { signal: stop.signal, onProgress: setSent, onWaiting: setWaiting })
      .then((id) => !stop.signal.aborted && setAudioId(id))
      .catch((e: Error) => {
        if (stop.signal.aborted) return;
        setRefused(true);
        setQueued(false);
        setError(e.message);
      });
    return () => stop.abort();
  }, [file]);

  // leaving would lose the upload
  useEffect(() => {
    const ask = (e: BeforeUnloadEvent) => e.preventDefault();
    // a link inside the app doesn't unload the page, so it asks for itself
    const onLink = (e: MouseEvent) => {
      const link = e.target instanceof Element ? e.target.closest<HTMLAnchorElement>("a[href]") : null;
      if (!link || link.target === "_blank" || e.metaKey || e.ctrlKey || e.shiftKey) return;
      if (window.confirm("Leave this page? The episode isn’t published, and it won’t be saved.")) return;
      e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener("beforeunload", ask);
    document.addEventListener("click", onLink, true);
    return () => {
      window.removeEventListener("beforeunload", ask);
      document.removeEventListener("click", onLink, true);
    };
  }, []);

  const drop = (id: string | null | undefined) => {
    if (id) void fetch(`/api/media/${id}`, { method: "DELETE" }).catch(() => {});
  };
  const cancel = () => {
    drop(audioId);
    drop(picture?.id);
    onCancel();
  };

  const addPicture = async (f: File) => {
    setError(null);
    const preview = URL.createObjectURL(f);
    setPicture({ id: null, preview, alt: "" });
    try {
      const id = await uploadImage(await compressImage(f, 1600), "picture.jpg");
      if (!id) throw new Error("The picture didn’t upload. Try it again.");
      setPicture((p) => (p?.preview === preview ? { ...p, id } : p));
    } catch (e) {
      setPicture(null);
      setError((e as Error).message);
    }
  };

  const time = (text: string) => (text.trim() ? parseTime(text) : null);
  const problem = (): string | null => {
    const late = (at: number | null) => at != null && seconds != null && at >= seconds;
    if (!title.trim()) return "Give the episode a title.";
    if (lead === "text" && quote.length > QUOTE_MAX) return "The line is too long. One sentence is best.";
    if (lead === "text" && quote.trim() && saidAt.trim() && time(saidAt) == null) return "Write the time as minutes and seconds, like 6:20.";
    if (lead === "text" && quote.trim() && late(time(saidAt))) return `The episode is ${formatTime(seconds!)} long, so the line can’t be said at ${saidAt.trim()}.`;
    for (const at of Object.values(answers)) {
      if (at.trim() && time(at) == null) return "Write the times of your answers as minutes and seconds, like 4:12.";
      if (late(time(at))) return `The episode is ${formatTime(seconds!)} long, so an answer can’t start at ${at.trim()}.`;
    }
    if (lead === "picture" && picture && !picture.id) return "The picture is still uploading. Try again in a moment.";
    return null;
  };

  const publish = (named = hasShow) => {
    const wrong = problem();
    setError(wrong);
    if (wrong) return;
    if (!named) setNaming(true);
    else setQueued(true);
  };

  const send = useCallback(async () => {
    if (!audioId) return;
    setSending(true);
    const at = (text: string) => (text.trim() ? parseTime(text) : null);
    const r = await createEpisodeAction({
      audioId,
      seconds: seconds ?? 0,
      title,
      notes,
      lead,
      quote: quote.trim() || null,
      quoteAt: at(saidAt),
      picture: picture?.id ? { id: picture.id, alt: picture.alt.trim() } : null,
      visibility: audience,
      language,
      answered: Object.entries(answers).map(([uri, t]) => ({ uri, at: at(t) })),
    }).catch(() => ({ error: "That didn’t go through. Try again." }));
    setSending(false);
    setQueued(false);
    if ("error" in r) return setError(r.error);
    onPublished();
    router.push(`${r.href}?new=1`);
  }, [audioId, seconds, title, notes, lead, quote, saidAt, picture, audience, language, answers, onPublished, router]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the upload finishing is what sends it
    if (queued && audioId && !sending) void send();
  }, [queued, audioId, sending, send]);

  const done = audioId != null;
  const share = done ? 1 : sent / file.size;
  const button = sending || (queued && done) ? "Publishing…" : done ? "Publish" : "Publish when it’s uploaded";

  return (
    <div data-uploading="" className="relative flex min-h-0 flex-1 flex-col">
      <div className="flex h-[54px] shrink-0 items-center justify-between gap-3 border-b px-(--gutter) sm:h-14 sm:px-6">
        <button type="button" onClick={cancel} className="-ml-2 h-9 rounded-lg px-2 text-[14.5px] text-ink-2 hover:bg-muted hover:text-foreground">
          Cancel
        </button>
        <span className="font-mono text-[11px] font-medium tracking-[0.08em] text-highlight uppercase">Episode {podcast.number}</span>
        <AudienceToggle value={audience} onChange={setAudience} disabled={queued} />
      </div>

      <div className="flex-1 px-(--gutter) pt-4 pb-6 sm:px-6">
        <div className="rounded-(--r-media) border bg-card px-4 py-3.5 sm:bg-background">
          <div className="flex items-baseline justify-between gap-3 text-[15px]">
            <span className="min-w-0 truncate font-medium">{file.name}</span>
            <button type="button" disabled={queued} onClick={() => audioInput.current?.click()} className="shrink-0 text-[14px] font-medium text-highlight hover:underline disabled:opacity-45">
              Replace
            </button>
            <input
              ref={audioInput}
              type="file"
              accept=".mp3,.m4a,audio/mpeg,audio/mp4,audio/x-m4a"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) {
                  drop(audioId);
                  onFile(f);
                }
                e.target.value = "";
              }}
            />
          </div>
          <div role="progressbar" aria-label="Upload" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(share * 100)} className="mt-3 h-1 overflow-hidden rounded-full bg-muted">
            <div className="h-full rounded-full bg-highlight transition-[width] duration-300" style={{ width: `${share * 100}%` }} />
          </div>
          <p className="mt-2 flex justify-between gap-3 text-[13.5px] text-muted-foreground tabular-nums" aria-live="polite">
            <span>
              {refused ? "Not uploaded" : done ? "Uploaded" : waiting ? "No connection. It carries on by itself." : `${sent ? mb(sent) : 0} of ${mb(file.size)} MB`}
            </span>
            {seconds != null && <span>{formatLength(seconds)}</span>}
          </p>
        </div>

        <textarea
          value={title}
          rows={1}
          maxLength={150}
          autoFocus
          onChange={(e) => setTitle(e.target.value.replace(/\n/g, " "))}
          placeholder="Title"
          aria-label="Title"
          className="field-sizing-content mt-6 w-full resize-none bg-transparent font-serif text-[30px] leading-[1.08] tracking-[-0.022em] outline-none placeholder:text-muted-foreground sm:text-[34px]"
        />
        <textarea
          value={notes}
          rows={3}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="What’s in it, who’s in it, links. Times like 12:40 become buttons."
          aria-label="Show notes"
          className="field-sizing-content mt-2.5 min-h-[84px] w-full resize-none bg-transparent font-serif text-[18px] leading-[1.5] outline-none placeholder:text-muted-foreground placeholder:italic"
        />

        <section aria-label="How the post looks in the feed" className="mt-5 border-t pt-[18px]">
          <div className="mb-3 flex items-center justify-between gap-3">
            <p className="text-sm font-medium" id="lead-label">
              Lead the post with
            </p>
            <div role="group" aria-labelledby="lead-label" className="flex gap-0.5 rounded-[13px] bg-muted p-[3px]">
              {(["text", "picture"] as const).map((l) => (
                <button
                  key={l}
                  type="button"
                  aria-pressed={lead === l}
                  onClick={() => setLead(l)}
                  className={`h-[34px] rounded-[10px] px-3.5 text-[14px] font-medium transition-colors ${lead === l ? "bg-card text-foreground ring-1 ring-border" : "text-ink-2 hover:text-foreground"}`}
                >
                  {l === "text" ? "Text" : "Picture"}
                </button>
              ))}
            </div>
          </div>
          {lead === "text" ? (
            <>
              <textarea
                value={quote}
                rows={2}
                onChange={(e) => setQuote(e.target.value.replace(/\n/g, " "))}
                placeholder="A line somebody says in the episode"
                aria-label="A line from the episode"
                className={`${fieldClass} field-sizing-content resize-none px-3.5 py-3 font-serif text-[19px]! leading-[1.32]! italic`}
              />
              <label className="mt-2.5 flex items-center gap-2 text-[13.5px] text-muted-foreground">
                Said at
                <Input size="md" value={saidAt} onChange={(e) => setSaidAt(e.target.value)} inputMode="text" placeholder="6:20" aria-label="When the line is said" className="w-[84px] text-center tabular-nums" />
                <span>{quote.trim() ? "Listeners can start right there." : "Without a line, the title leads."}</span>
              </label>
            </>
          ) : (
            <div className="flex items-center gap-4">
              {picture || podcast.show ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img src={picture?.preview ?? podcast.show!.cover} alt="" className={`size-[96px] shrink-0 rounded-(--r-media) object-cover ring-1 ring-border ${picture && !picture.id ? "animate-pulse" : ""}`} />
              ) : (
                <span aria-hidden className="size-[96px] shrink-0 rounded-(--r-media) border-[1.5px] border-dashed border-input" />
              )}
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap gap-2">
                  <Button type="button" variant="secondary" onClick={() => pictureInput.current?.click()}>
                    {picture ? "Choose another" : "Choose a picture"}
                  </Button>
                  {picture && (
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={() => {
                        drop(picture.id);
                        setPicture(null);
                      }}
                    >
                      Use the cover
                    </Button>
                  )}
                </div>
                {picture ? (
                  <Input size="md" value={picture.alt} onChange={(e) => setPicture({ ...picture, alt: e.target.value })} placeholder="Describe it for people who can’t see it" aria-label="Describe the picture" className="mt-2" />
                ) : (
                  <p className="mt-2 text-[13.5px] text-muted-foreground">Until you do, the show’s cover leads.</p>
                )}
              </div>
              <input
                ref={pictureInput}
                type="file"
                accept="image/*"
                hidden
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) {
                    drop(picture?.id);
                    void addPicture(f);
                  }
                  e.target.value = "";
                }}
              />
            </div>
          )}
        </section>

        {podcast.kept.length > 0 && (
          <section aria-label="Replies you kept" className="mt-6 border-t pt-[18px]">
            <p className="text-sm font-medium">Did you answer any of these?</p>
            <p className="mt-0.5 text-[13.5px] text-muted-foreground">Tick a reply and say when you answer it. They get a reply that tells them where to listen.</p>
            <ul className="mt-2 divide-y">
              {podcast.kept.map((r) => {
                const on = r.uri in answers;
                return (
                  <li key={r.uri} className="flex items-start gap-3 py-3">
                    <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-3">
                      <input
                        type="checkbox"
                        checked={on}
                        onChange={(e) =>
                          setAnswers((a) => {
                            const next = { ...a };
                            if (e.target.checked) next[r.uri] = "";
                            else delete next[r.uri];
                            return next;
                          })
                        }
                        className="mt-1 size-[18px] shrink-0 accent-(--highlight)"
                      />
                      <ActorAvatar src={r.avatar} name={r.name} handle={r.handle} size={28} />
                      <span className="min-w-0">
                        <span className="block text-[14px] font-medium">{r.name}</span>
                        <span className="line-clamp-3 font-serif text-[16px] leading-[1.4]">{r.text}</span>
                      </span>
                    </label>
                    {on && (
                      <Input size="md" autoFocus value={answers[r.uri]} onChange={(e) => setAnswers((a) => ({ ...a, [r.uri]: e.target.value }))} placeholder="4:12" aria-label={`When you answer ${r.name}`} className="w-[78px] shrink-0 text-center tabular-nums" />
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </div>

      <div className="sticky bottom-0 shrink-0 border-t bg-background px-(--gutter) pt-3 pb-[max(0.875rem,env(safe-area-inset-bottom))] sm:bg-card sm:px-6">
        {error ? (
          <p role="alert" className="mb-2.5 text-center text-[13.5px] font-medium text-destructive">{error}</p>
        ) : (
          <p className="mb-2.5 text-center text-[13.5px] text-muted-foreground">
            {audience === "public" ? "Goes to your page, your followers and podcast apps" : "Goes to your followers only, not to podcast apps"}
          </p>
        )}
        <div className="flex items-center gap-2">
          <LanguagePicker value={language} onChange={setLanguage} mine={myLanguages} />
          {queued && !done ? (
            <Button type="button" variant="secondary" size="lg" className="flex-1" onClick={() => setQueued(false)}>
              Publishes when it’s uploaded. Wait with it
            </Button>
          ) : (
            <Button type="button" size="lg" className="flex-1" disabled={refused || sending || queued} onClick={() => publish()}>
              {button}
            </Button>
          )}
        </div>
      </div>

      {naming && (
        <Sheet onClose={() => setNaming(false)} label="Name your podcast">
          <div className="max-h-[78vh] overflow-y-auto px-0.5">
            <h2 className="font-serif text-[27px] leading-[1.1] tracking-[-0.02em]">Your first episode</h2>
            <p className="mt-1.5 mb-5 text-[14px] text-muted-foreground">Podcast apps list shows, so it needs a name. You can change all of this later in Settings.</p>
            <ShowForm
              show={null}
              author={podcast.author}
              brief
              submitLabel="Save and publish"
              onSaved={() => {
                setNaming(false);
                setHasShow(true);
                publish(true);
              }}
            />
          </div>
        </Sheet>
      )}
    </div>
  );
}
