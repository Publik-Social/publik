"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { ChevronRight, Image as Picture } from "lucide-react";
import { createEventAction, saveEventAction, type EventForm as Form, type FormProblem, type Telling } from "@/app/events/actions";
import { AppHeader, type Me } from "@/components/app-header";
import { frame } from "@/components/page-frame";
import { MovePhoto } from "@/components/events/move-photo";
import { PaperCanvas } from "@/components/events/paper-canvas";
import { B, bigButton, Cover, EventSheet, Field, Problem, S } from "@/components/events/parts";
import { usePicture } from "@/components/use-picture";
import { Button } from "@/components/ui/button";
import { DateField, TimeField } from "@/components/ui/date-time";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { isKind, EVENT_KINDS, PAPERS, paperPicture, WORDS_MAX, type Paper } from "@/lib/events/paper";
import { SPOT, type Spot } from "@/lib/events/spot";
import { DRAFT_KEY, handedUsed, takeHanded } from "@/lib/handed-post";

/** What she began on this device and didn't finish. */
const KEPT = "publik:event-draft";
const COVER_MAX_PX = 1600;
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

const PROBLEMS: Record<FormProblem, string> = {
  title: "Give the event a name.",
  date: "Pick a date.",
  start: "Pick when it starts.",
  past: "That time has already been.",
  place: "Write where it is, or paste a link.",
  link: "That link doesn’t work. Copy the whole address.",
  join: "Paste the whole link, with https.",
  places: "Write a whole number, or leave it empty for no limit.",
  cover: "That picture couldn’t be used. Try another.",
};

type Fields = Omit<Form, "coverId" | "spot">;
type Panel = "audience" | "address" | "link" | "places" | "gettingIn";
const EMPTY: Fields = { title: "", date: "", start: "19:00", end: "", zone: "", place: "", about: "", audience: "everyone", address: "", link: "", places: "", gettingIn: "", paper: "", paperWords: "" };

type Head = { handle: string; me: Me; unread: number; activity: number; back: string };

const NO_DATE = { day: "", month: "" };
const paperIn = (form: Fields): Paper | null => (isKind(form.paper) ? { kind: form.paper, words: form.paperWords.trim() } : null);
const dateIn = ({ date }: Fields) => {
  const [, month, day] = date.split("-").map(Number);
  return day ? { day, month: MONTHS[month - 1] ?? "" } : NO_DATE;
};
/** Everything the paper picture is drawn from. */
const paperKey = (form: Fields) => JSON.stringify([paperIn(form), dateIn(form)]);

const today = () => new Date().toLocaleDateString("sv-SE");
const online = (place: string) => /^https?:\/\//i.test(place.trim());
const list = (names: string[]) => new Intl.ListFormat("en-GB").format(names);
/** the first few by name, so a big event still fits a phone */
const some = (names: string[]) => (names.length > 6 ? list([...names.slice(0, 5), `${names.length - 5} more`]) : list(names));

/**
 * One form to make an event and to change it: the picture, what, when, where
 * and a few words, then a few rows for what most events leave as it is. Making
 * it sends nothing. A new time or place asks first who should be told.
 */
export function EventForm({ id, initial, photo = null, coverId = null, spot: savedSpot = SPOT, head }: { id?: string; initial?: Fields; photo?: string | null; coverId?: string | null; spot?: Spot; /** for the header, which has the main button */ head: Head }) {
  const router = useRouter();
  const [form, setForm] = useState<Fields>(initial ?? EMPTY);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [problem, setProblem] = useState<FormProblem | "failed" | null>(null);
  const [ask, setAsk] = useState<Telling | null>(null);
  const [busy, start] = useTransition();
  const picture = usePicture(photo, COVER_MAX_PX, "event.jpg");
  const [spot, setSpot] = useState(savedSpot);
  const file = useRef<HTMLInputElement>(null);
  const from = useRef<"feed" | "own" | "full" | null>(null);
  const isNew = !id;
  // the paper picture that is saved or uploaded, and what it was drawn from
  const drawn = useRef<{ id: string; of: string; staged: boolean } | null>(initial?.paper && coverId ? { id: coverId, of: paperKey(initial), staged: false } : null);

  // what she had begun: here before, or in the post box a moment ago
  useEffect(() => {
    if (!isNew) return;
    const begun = takeHanded();
    let kept: Partial<Fields> = {};
    try {
      kept = JSON.parse(localStorage.getItem(KEPT) ?? "{}") as Partial<Fields>;
    } catch {
      // unreadable: start afresh
    }
    if (begun) from.current = begun.from;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setForm({ ...EMPTY, ...kept, ...(begun?.text && { about: begun.text }), zone: Intl.DateTimeFormat().resolvedOptions().timeZone });
    const image = begun?.files.find((f) => f.type.startsWith("image/"));
    if (image) void picture.pick(image);
    // once, when the page is there
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const change = (some: Partial<Fields>) => {
    const next = { ...form, ...some };
    setForm(next);
    setProblem(null);
    if (isNew) localStorage.setItem(KEPT, JSON.stringify(next));
  };
  const set = (key: keyof Fields) => (e: { target: { value: string } }) => change({ [key]: e.target.value });

  /** The paper picture as an upload; made once for the same words and date. */
  const drawnId = async (): Promise<string> => {
    const of = paperKey(form);
    if (drawn.current?.of === of) return drawn.current.id;
    const body = new FormData();
    body.append("file", await paperPicture(paperIn(form)!, dateIn(form)));
    const res = await fetch("/api/media", { method: "POST", body });
    if (!res.ok) throw new Error("the picture wasn't uploaded");
    const old = drawn.current;
    drawn.current = { id: ((await res.json()) as { id: string }).id, of, staged: true };
    if (old?.staged) void fetch(`/api/media/${old.id}`, { method: "DELETE" }).catch(() => {});
    return drawn.current.id;
  };

  const save = (tell: "ask" | "yes" | "no" = "ask") =>
    start(async () => {
      setProblem(null);
      const edit = picture.edit;
      try {
        const photoId = edit.state === "staged" ? edit.id : edit.state === "removed" || initial?.paper ? null : coverId;
        const input: Form = { ...form, coverId: isKind(form.paper) ? await drawnId() : photoId, spot };
        const done = await (id ? saveEventAction(id, input, tell) : createEventAction(input));
        if ("problem" in done) {
          setAsk(null);
          setProblem(done.problem);
          if (done.problem === "places") setPanel("places");
          else if (done.problem === "join") setPanel("link");
          else document.getElementById(`event-${done.problem === "link" ? "place" : done.problem === "past" ? "date" : done.problem}`)?.focus();
        } else if ("ask" in done) setAsk(done.ask);
        else {
          if (isNew) {
            localStorage.removeItem(KEPT);
            if (from.current === "full") localStorage.removeItem(DRAFT_KEY);
            if (from.current) handedUsed(from.current);
          }
          router.push(isNew ? `/manage/events/${done.slug}/send` : `/manage/events/${done.slug}`);
        }
      } catch {
        setAsk(null);
        setProblem("failed");
      }
    });

  const at = (...keys: FormProblem[]) => (problem && problem !== "failed" && keys.includes(problem) ? PROBLEMS[problem] : null);
  const [, month, date] = form.date.split("-").map(Number);
  const paper = paperIn(form);
  const isOnline = online(form.place);
  const cover = paper ? (
    <PaperCanvas paper={paper} date={dateIn(form)} className="block h-[200px] w-full rounded-[16px] lg:h-[320px]" />
  ) : (
    <Cover photo={picture.src} spot={spot} day={date || ""} month={MONTHS[(month || 0) - 1] ?? ""} />
  );
  const button = (
    <Button type="submit" form="event-form" disabled={busy || picture.uploading}>
      {busy && !ask ? "Saving…" : isNew ? "Create event" : "Save"}
    </Button>
  );

  return (
    <>
      <AppHeader {...head} authed tabs={false} dim folio={{ section: isNew ? "New event" : "Event" }} action={button} />
      <div className={`${frame} pt-4 lg:pt-9`}>
      <form
        id="event-form"
        noValidate
        className="mx-auto grid w-full max-w-(--measure) grid-cols-1 gap-5"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <div className="relative">
          {picture.src && !paper ? <MovePhoto spot={spot} onMove={setSpot}>{cover}</MovePhoto> : cover}
          <div className="absolute top-[188px] right-3 flex -translate-y-full gap-2 lg:top-[308px]">
            {picture.src && !paper && (
              <Button type="button" variant="outline" disabled={picture.uploading} onClick={() => void picture.clear("removed").then(() => setSpot(SPOT))}>
                Remove
              </Button>
            )}
            <Button type="button" variant="outline" disabled={picture.uploading} onClick={() => file.current?.click()}>
              <Picture strokeWidth={1.6} />
              {/* on a phone the words would cover the month drawn on the cover */}
              <span className={(paper || (!picture.src && month)) && !picture.uploading ? "max-sm:sr-only" : undefined}>
                {picture.uploading ? "Uploading…" : picture.src && !paper ? "Change" : "Add a photo"}
              </span>
            </Button>
          </div>
          <input
            ref={file}
            type="file"
            accept="image/*"
            aria-label="Photo"
            className="sr-only"
            tabIndex={-1}
            onChange={(e) => {
              const chosen = e.target.files?.[0];
              if (chosen) void picture.pick(chosen).then((taken) => {
                if (!taken) return;
                setSpot(SPOT);
                change({ paper: "" });
              });
              e.target.value = "";
            }}
          />
        </div>
        {(!picture.src || paper) && (
          <div className="grid gap-5">
            <div role="radiogroup" aria-label="Picture" className="grid grid-cols-6 gap-2 sm:max-w-[420px]">
              {(["", ...EVENT_KINDS] as const).map((kind) => (
                <label
                  key={kind}
                  title={kind ? PAPERS[kind].name : "The date"}
                  className={`relative aspect-square cursor-pointer overflow-hidden rounded-[12px] ring-offset-2 ring-offset-background has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50 ${form.paper === kind ? "ring-2 ring-foreground" : ""}`}
                >
                  <input
                    type="radio"
                    name="paper"
                    aria-label={kind ? PAPERS[kind].name : "The date"}
                    checked={form.paper === kind}
                    onChange={() => change({ paper: kind })}
                    className="sr-only"
                  />
                  {kind ? (
                    <PaperCanvas paper={{ kind, words: "" }} date={NO_DATE} closer={kind === "ticket" ? 1.15 : 1.35} className="block size-full" />
                  ) : (
                    <span className="flex size-full items-center justify-center bg-warm font-serif text-[25px] leading-none tracking-[-0.03em]" aria-hidden>
                      <span className="translate-y-[2px]">{date || 21}</span>
                    </span>
                  )}
                </label>
              ))}
            </div>
            {paper && (
              <Field label="Words on the picture" hint="Two or three are enough. Without any, it says the date.">
                <Input value={form.paperWords} onChange={set("paperWords")} maxLength={WORDS_MAX} autoComplete="off" />
              </Field>
            )}
          </div>
        )}
        {(picture.error || at("cover")) && <Problem>{picture.error ?? at("cover")}</Problem>}

        <Field label="Name" error={at("title")}>
          <Input id="event-title" value={form.title} onChange={set("title")} maxLength={100} autoComplete="off" />
        </Field>
        <div className="grid grid-cols-2 gap-x-2 gap-y-5 sm:grid-cols-[1.6fr_1fr_1fr]">
          <div className="min-w-0 max-sm:col-span-2">
            <Field label="Date" error={at("date", "past")}>
              <DateField id="event-date" value={form.date} min={isNew ? today() : undefined} onChange={(date) => change({ date })} />
            </Field>
          </div>
          <Field label="Starts" error={at("start")}>
            <TimeField id="event-start" value={form.start} onChange={(start) => change({ start })} />
          </Field>
          <Field label="Ends, if you know">
            <TimeField value={form.end} onChange={(end) => change({ end })} after={form.start} none="No end" />
          </Field>
        </div>
        <Field label="Place or link" error={at("place", "link")} hint={isOnline ? "People get the link when they’ve said yes." : undefined}>
          <Input id="event-place" value={form.place} onChange={set("place")} maxLength={300} autoComplete="off" />
        </Field>
        <Field label="About">
          <Textarea value={form.about} onChange={set("about")} maxLength={5000} className="field-sizing-content min-h-[92px]" />
        </Field>

        <div className="rounded-(--r-media) border bg-card px-4">
          <Line name="Who it’s for" value={form.audience === "invited" ? "Only people I invite" : "Everyone"} onClick={() => setPanel("audience")} />
          {!isOnline && <Line name="Exact address" value={form.address ? "After they say yes" : null} onClick={() => setPanel("address")} />}
          {!isOnline && <Line name="Join online" value={form.link ? "After they say yes" : null} onClick={() => setPanel("link")} />}
          <Line name="Places" value={form.places || null} none="No limit" onClick={() => setPanel("places")} />
          <Line name="Getting in" value={form.gettingIn || null} onClick={() => setPanel("gettingIn")} />
        </div>
        {problem === "failed" && <Problem>That didn’t save. What you wrote is still here, so try again.</Problem>}
        {isNew && <p className={S}>Nobody gets a message until you send one.</p>}
      </form>
      </div>

      {panel === "audience" && (
        <EventSheet title="Who it’s for" onClose={() => setPanel(null)}>
          <div className="grid gap-2" role="group" aria-label="Who it’s for">
            {(
              [
                ["everyone", "Everyone", "It’s on your page, and anyone can say yes."],
                ["invited", "Only people I invite", "It’s on no list. Only people with the link find it."],
              ] as const
            ).map(([value, name, line]) => (
              <button
                key={value}
                type="button"
                aria-pressed={form.audience === value}
                onClick={() => {
                  change({ audience: value });
                  setPanel(null);
                }}
                className={`rounded-(--r-media) border px-4 py-3 text-left transition-colors hover:bg-tonal ${form.audience === value ? "border-highlight bg-tile" : ""}`}
              >
                <span className={`${B} block font-medium`}>{name}</span>
                <span className={`${S} block`}>{line}</span>
              </button>
            ))}
          </div>
        </EventSheet>
      )}
      {panel === "address" && (
        <Panelled title="Exact address" value={form.address} onSave={(address) => change({ address })} onClose={() => setPanel(null)}>
          {(value, setValue, done) => (
            <>
              <Field label="Address" hint="Street, floor and door code. People see it when they’ve said yes.">
                <Input value={value} onChange={(e) => setValue(e.target.value)} maxLength={300} autoComplete="off" />
              </Field>
              {form.audience === "everyone" && value.trim() !== "" && (
                <p className={B}>Your event is for everyone, so anyone who says yes sees this. Is it your home? Make the event only for people you invite.</p>
              )}
              <div className="grid gap-2">
                <Button size="lg" className={bigButton} onClick={() => done()}>
                  Save
                </Button>
                {form.audience === "everyone" && value.trim() !== "" && (
                  <Button
                    variant="secondary"
                    size="lg"
                    className={bigButton}
                    onClick={() => {
                      change({ address: value.trim(), audience: "invited" });
                      setPanel(null);
                    }}
                  >
                    Only people I invite
                  </Button>
                )}
              </div>
            </>
          )}
        </Panelled>
      )}
      {panel === "link" && (
        <Panelled title="Join online" value={form.link} onSave={(link) => change({ link })} onClose={() => setPanel(null)}>
          {(value, setValue, done) => (
            <>
              <Field label="Link" hint="For those who can’t be there. People see it when they’ve said yes." error={at("join")}>
                <Input value={value} onChange={(e) => setValue(e.target.value)} type="url" inputMode="url" autoCapitalize="none" maxLength={300} autoComplete="off" />
              </Field>
              <Button size="lg" className={bigButton} onClick={() => done()}>
                Save
              </Button>
            </>
          )}
        </Panelled>
      )}
      {panel === "places" && (
        <Panelled title="Places" value={form.places} onSave={(places) => change({ places })} onClose={() => setPanel(null)}>
          {(value, setValue, done) => (
            <>
              <Field label="How many people" hint="Everyone someone brings counts. Leave it empty for no limit." error={at("places")}>
                <Input value={value} onChange={(e) => setValue(e.target.value.replace(/\D/g, ""))} inputMode="numeric" maxLength={6} />
              </Field>
              <Button size="lg" className={bigButton} onClick={() => done()}>
                Save
              </Button>
            </>
          )}
        </Panelled>
      )}
      {panel === "gettingIn" && (
        <Panelled title="Getting in" value={form.gettingIn} onSave={(gettingIn) => change({ gettingIn })} onClose={() => setPanel(null)}>
          {(value, setValue, done) => (
            <>
              <Field label="What’s good to know" hint="Stairs, lift, toilet, how loud it is.">
                <Textarea value={value} onChange={(e) => setValue(e.target.value)} maxLength={500} className="min-h-[92px]" />
              </Field>
              <Button size="lg" className={bigButton} onClick={() => done()}>
                Save
              </Button>
            </>
          )}
        </Panelled>
      )}

      {ask && (
        <EventSheet title={`Tell guests about the ${Number(ask.time) + Number(ask.place) + Number(ask.link) > 1 ? "changes" : ask.time ? "new time" : ask.link ? "link" : "new place"}?`} onClose={() => setAsk(null)}>
          {ask.time && (
            <p className={B}>
              It starts at <b className="font-semibold">{form.start}</b> on {date} {MONTHS[(month || 1) - 1]}
              {form.end ? `, and ends at ${form.end}` : ""}.
            </p>
          )}
          <p className={B}>
            {ask.told.length > 0 && `${some(ask.told)} ${ask.told.length === 1 ? "gets" : "get"} an email. `}
            {ask.ring.length > 0 && `Nobody emails ${some(ask.ring)}, so tell them yourself.`}
          </p>
          <div className="grid gap-2">
            {ask.told.length > 0 && (
              <Button size="lg" className={bigButton} disabled={busy} onClick={() => save("yes")}>
                Save and tell them
              </Button>
            )}
            <Button variant={ask.told.length > 0 ? "secondary" : "default"} size="lg" className={bigButton} disabled={busy} onClick={() => save("no")}>
              {ask.told.length > 0 ? "Save without telling" : "Save"}
            </Button>
          </div>
        </EventSheet>
      )}
    </>
  );
}

function Line({ name, value, none = "Add", onClick }: { name: string; value: string | null; none?: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="flex min-h-[52px] w-full items-center justify-between gap-4 border-b py-3 text-left last:border-b-0">
      <span className={`${B} shrink-0`}>{name}</span>
      <span className={`${S} flex min-w-0 items-center gap-1.5`}>
        <span className="truncate">{value ?? none}</span>
        <ChevronRight className="size-4 shrink-0" strokeWidth={1.6} aria-hidden />
      </span>
    </button>
  );
}

/** A sheet for one row: what's typed counts once it's saved. */
function Panelled({
  title,
  value: before,
  onSave,
  onClose,
  children,
}: {
  title: string;
  value: string;
  onSave: (value: string) => void;
  onClose: () => void;
  children: (value: string, set: (value: string) => void, done: () => void) => ReactNode;
}) {
  const [value, setValue] = useState(before);
  return (
    <EventSheet title={title} onClose={onClose}>
      {children(value, setValue, () => {
        onSave(value.trim());
        onClose();
      })}
    </EventSheet>
  );
}
