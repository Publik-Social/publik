"use client";

import { useRef, useState, useTransition } from "react";
import { ImagePlus } from "lucide-react";
import { introduceAction } from "@/app/introduce/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { fieldClass } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Person } from "@/components/person";
import { uprightPicture } from "@/components/upright";
import { INTRO_MAX, type IntroAnswer } from "@/lib/introduction-shape";

const SAID: Partial<Record<IntroAnswer, string>> = {
  words: "Write a few words first.",
  name: "Write your name. It can’t have a web address in it.",
  picture: "That picture didn’t work. Try another one.",
  link: "That doesn’t look like a web address.",
  address: "That doesn’t look like an email address.",
  nomail: "That address can’t get email. Check the part after the @.",
  wait: "That’s a lot in a short time. Try again in a while.",
  closed: "Introductions aren’t open right now.",
  failed: "That didn’t work. Try again in a moment.",
};

type Essay = { id: string; title: string; cover: string | null };
/** shown to press; the others are in the list under them */
const TILES = 3;

/** The words first, then who they come from. */
export function IntroduceForm({ writer, first, essays, essay, known }: { writer: string; first: string; essays: Essay[]; essay: string; known: string | null }) {
  const [form, setForm] = useState({ words: "", essay, name: "", about: "", url: "", email: "", mayMeet: false, picture: null as string | null });
  const [answer, setAnswer] = useState<IntroAnswer | null>(null);
  const [unread, setUnread] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const [busy, start] = useTransition();
  const set = (next: Partial<typeof form>) => setForm((f) => ({ ...f, ...next }));
  if (answer === "check" || answer === "waiting") {
    return (
      <div role="status" className="max-w-[560px]">
        <h2 className="font-serif text-[30px] leading-tight tracking-[-0.02em]">{answer === "check" ? "Check your email." : "Thank you."}</h2>
        <p className="mt-2 font-serif text-[18px] leading-[1.45] text-ink-2">
          {answer === "check" ? `We sent a button to ${form.email}. Press it, and ${first} gets to read what you wrote.` : `${first} reads it first. When it’s up, you get an email with a page to send to friends.`}
        </p>
      </div>
    );
  }
  const tiles = essays.slice(0, TILES);
  const chosen = essays.find((e) => e.id === form.essay);
  const name = known ?? form.name.trim();
  return (
    <div className="grid gap-12 lg:grid-cols-2 lg:gap-20">
      <form
        className="grid content-start gap-7"
        onSubmit={(e) => {
          e.preventDefault();
          start(async () => setAnswer(await introduceAction(form).catch((): IntroAnswer => "failed")));
        }}
      >
        <div className="grid gap-2">
          <Label htmlFor="intro_words">What would you tell a friend about {first}?</Label>
          <Textarea id="intro_words" rows={4} maxLength={INTRO_MAX.words} value={form.words} onChange={(e) => set({ words: e.target.value })} className="rounded-2xl px-4 py-3.5 font-serif text-[22px] leading-[1.4] sm:text-[23px]" />
        </div>
        {tiles.length > 0 && (
          <fieldset className="min-w-0">
            <legend className="mb-2.5 text-sm font-medium">What should they read first?</legend>
            <div className="grid grid-cols-3 items-start gap-3">
              {tiles.map((e) => {
                const on = form.essay === e.id;
                return (
                  <button key={e.id} type="button" aria-pressed={on} onClick={() => set({ essay: on ? "" : e.id })} className="group min-w-0 rounded-[14px] text-left outline-none">
                    <span className={`block overflow-hidden rounded-[14px] ring-offset-2 ring-offset-background transition-shadow group-focus-visible:ring-2 group-focus-visible:ring-ring ${on ? "ring-2 ring-highlight" : ""} ${e.cover ? "" : "border bg-card"}`}>
                      {e.cover ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={`/api/media/${e.cover}`} alt="" className="h-[84px] w-full bg-muted object-cover sm:h-[108px]" />
                      ) : (
                        <span className="flex h-[84px] items-end p-3 font-serif text-[16px] leading-[1.15] sm:h-[108px] sm:text-[19px]">
                          <span className="line-clamp-3">{e.title}</span>
                        </span>
                      )}
                    </span>
                    {e.cover && <span className="mt-2 block font-serif text-[16px] leading-[1.2] text-pretty">{e.title}</span>}
                  </button>
                );
              })}
            </div>
            {essays.length > tiles.length && (
              <select aria-label="Another essay" value={tiles.some((e) => e.id === form.essay) ? "" : form.essay} onChange={(e) => set({ essay: e.target.value })} className={`${fieldClass} mt-3 h-11 px-3`}>
                <option value="">Another essay…</option>
                {essays.slice(TILES).map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.title}
                  </option>
                ))}
              </select>
            )}
          </fieldset>
        )}
        <fieldset className="grid min-w-0 gap-3">
          <legend className="mb-2.5 text-sm font-medium">You</legend>
          <div className="grid grid-cols-[84px_1fr] items-start gap-4">
            <button
              type="button"
              onClick={() => (form.picture ? set({ picture: null }) : file.current?.click())}
              className="group grid gap-1.5 text-[13px] text-muted-foreground outline-none hover:text-foreground"
            >
              <span className={`flex h-[98px] w-[84px] items-center justify-center overflow-hidden rounded-(--av-r) group-focus-visible:ring-2 group-focus-visible:ring-ring ${form.picture ? "" : "border border-dashed border-field-border-hover bg-card"}`}>
                {form.picture ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={form.picture} alt="You" className="size-full object-cover" />
                ) : (
                  <ImagePlus className="size-5" strokeWidth={1.6} />
                )}
              </span>
              {form.picture ? "Remove" : "Add a picture"}
            </button>
            <input
              ref={file}
              type="file"
              accept="image/*"
              className="hidden"
              aria-label="A picture of you"
              onChange={async (e) => {
                const picked = e.target.files?.[0];
                e.target.value = "";
                if (!picked) return;
                const picture = await uprightPicture(picked);
                setUnread(!picture);
                if (picture) set({ picture });
              }}
            />
            <div className="grid gap-2.5">
              {known ? <p className="flex h-11 items-center text-[16px] font-medium">{known}</p> : <Input aria-label="Your name" placeholder="Your name" autoComplete="name" maxLength={INTRO_MAX.name} value={form.name} onChange={(e) => set({ name: e.target.value })} />}
              <Input aria-label="Who you are, in a few words" placeholder="Teacher in Lund" maxLength={INTRO_MAX.about} value={form.about} onChange={(e) => set({ about: e.target.value })} />
            </div>
          </div>
          {unread && (
            <p role="alert" className="text-[13.5px] text-destructive">
              This browser can&rsquo;t open that picture. Try a JPEG or a PNG.
            </p>
          )}
          <Input aria-label="Your own page, if you have one" placeholder="Your own page, if you have one" inputMode="url" autoCapitalize="none" autoCorrect="off" maxLength={INTRO_MAX.url} value={form.url} onChange={(e) => set({ url: e.target.value })} />
          {!known && (
            <div className="grid gap-1.5">
              <Input type="email" aria-label="Your email" placeholder="Your email" autoComplete="email" value={form.email} onChange={(e) => set({ email: e.target.value })} />
              <p className="text-xs text-muted-foreground">Only {first} sees your email.</p>
            </div>
          )}
        </fieldset>
        <label className="flex cursor-pointer items-start gap-2.5 text-[14px] leading-5 text-ink-2">
          <input type="checkbox" checked={form.mayMeet} onChange={(e) => set({ mayMeet: e.target.checked })} className="mt-px size-[18px] shrink-0 accent-[var(--action)]" />
          {first} may introduce me back in a newsletter, with my name, picture and page
        </label>
        {answer && SAID[answer] && (
          <p role="alert" className="text-[13.5px] text-destructive">
            {SAID[answer]}
          </p>
        )}
        <Button type="submit" size="lg" className="justify-self-start" disabled={busy || !form.words.trim()}>
          {busy ? "One moment…" : `Send to ${first}`}
        </Button>
      </form>
      <aside aria-label="What your friends see" className="self-start rounded-[20px] bg-card p-7 max-lg:border-t lg:sticky lg:top-24 lg:p-9">
        <p className="mb-5 text-[14px] text-muted-foreground">What your friends see</p>
        <Person src={form.picture} name={`${name || "You"} ${name ? "introduces" : "introduce"} ${writer}`} line={form.about} />
        <p className={`mt-5 font-serif tracking-[-0.018em] break-words whitespace-pre-line text-pretty ${form.words.trim() ? "" : "text-muted-foreground/60"} ${form.words.length > 260 ? "text-[21px] leading-[1.38]" : "text-[29px] leading-[1.18] sm:text-[36px]"}`}>{form.words.trim() || "Your words, in large letters."}</p>
        {chosen && (
          <div className="mt-6">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {chosen.cover && <img src={`/api/media/${chosen.cover}`} alt="" className="mb-3.5 h-[190px] w-full rounded-(--r-media) bg-muted object-cover sm:h-[230px]" />}
            <p className={`font-serif text-[27px] leading-[1.12] tracking-[-0.018em] ${chosen.cover ? "" : "border-t pt-4"}`}>{chosen.title}</p>
          </div>
        )}
      </aside>
    </div>
  );
}
