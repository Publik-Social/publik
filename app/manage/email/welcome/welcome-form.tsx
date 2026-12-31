"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { previewEmailAction } from "@/app/manage/email/design/actions";
import { EmailPreview } from "@/components/email-preview";
import { SendTestEmail } from "@/components/send-test-email";
import { SaveBar } from "@/components/setting-controls";
import { EssayThumb } from "@/components/essay-thumb";
import { Empty, Message, Section } from "@/components/setting-parts";
import { SwitchRow } from "@/components/switch-row";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { WELCOME_ESSAYS, WELCOME_MAX, type Welcome } from "@/lib/email/welcome-shape";
import { saveWelcomeAction } from "./actions";

/** Write it, choose essays, turn it on. The preview follows; readers get what was saved. */
export function WelcomeForm({ saved: first, essays, testTo }: { saved: Welcome; essays: { id: string; title: string; cover: string | null }[]; testTo: string }) {
  const router = useRouter();
  const [saved, setSaved] = useState(first);
  const [welcome, setWelcome] = useState(first);
  const [preview, setPreview] = useState<string | null>(null);
  const [note, setNote] = useState<{ bad: boolean; text: string } | null>(null);
  const [saving, startSaving] = useTransition();
  const dirty = JSON.stringify(welcome) !== JSON.stringify(saved);
  const full = welcome.essays.length >= WELCOME_ESSAYS;
  const change = (next: Partial<Welcome>) => {
    setNote(null);
    setWelcome((w) => ({ ...w, ...next }));
  };

  // a moment after the last change; an answer that comes late is dropped
  useEffect(() => {
    let current = true;
    const t = setTimeout(() => {
      void previewEmailAction({ welcome }).then(
        (p) => current && setPreview(p.html),
        () => {},
      );
    }, 250);
    return () => {
      current = false;
      clearTimeout(t);
    };
  }, [welcome]);

  const save = () =>
    startSaving(async () => {
      const r = await saveWelcomeAction(welcome).catch(() => null);
      if (!r) return setNote({ bad: true, text: "That didn’t save. Try again." });
      if (!r.ok) return setNote({ bad: true, text: "Write a few words or choose an essay first, then save again." });
      setSaved(r.saved);
      setWelcome(r.saved);
      setNote({ bad: false, text: r.saved.on ? "Saved. Everyone who signs up from now on gets it." : "Saved. It’s off, so nobody gets it yet." });
      router.refresh();
    });

  return (
    <>
      {note && <Message bad={note.bad}>{note.text}</Message>}
      <SwitchRow name="on" checked={welcome.on} onChange={(on) => change({ on })} title="Welcome new readers" description="Sent once, just after they’ve signed up. Readers you already have don’t get it." />
      <Section title="Your words">
        <div className="grid gap-5 pt-4">
          <div className="grid gap-1.5">
            <Label htmlFor="welcome_title">Title</Label>
            <Input id="welcome_title" value={welcome.title} maxLength={WELCOME_MAX.title} placeholder="Welcome" onChange={(e) => change({ title: e.target.value })} />
            <p className="text-xs text-muted-foreground">Also the subject of the email.</p>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="welcome_words">Text</Label>
            <Textarea id="welcome_words" value={welcome.words} maxLength={WELCOME_MAX.words} rows={7} onChange={(e) => change({ words: e.target.value })} className="font-serif text-[18px] leading-[1.5] sm:text-[18px]" />
          </div>
        </div>
      </Section>
      <Section title="Essays to start with">
        {essays.length === 0 ? (
          <Empty>Once you&rsquo;ve published an essay for everyone, you can choose it here.</Empty>
        ) : (
          <div className="grid gap-5 pt-4">
            <div className="grid gap-2">
              <p className="text-xs text-muted-foreground">Up to three. They come in the order you choose them.</p>
              <ul className="max-h-[430px] divide-y overflow-y-auto rounded-(--r-media) border bg-card px-4">
                {essays.map((e) => {
                  const place = welcome.essays.indexOf(e.id);
                  const off = full && place < 0;
                  return (
                    <li key={e.id}>
                      <label className={`flex min-h-[60px] items-center gap-3 py-2 ${off ? "opacity-50" : "cursor-pointer"}`}>
                        <input
                          type="checkbox"
                          checked={place >= 0}
                          disabled={off}
                          onChange={() => change({ essays: place >= 0 ? welcome.essays.filter((id) => id !== e.id) : [...welcome.essays, e.id] })}
                          className="size-[18px] shrink-0 accent-[var(--action)]"
                        />
                        <EssayThumb cover={e.cover} />
                        <span className="min-w-0 flex-1 font-serif text-[19px] leading-[1.2] tracking-[-0.01em]">{e.title}</span>
                        {place >= 0 && <span className="shrink-0 font-serif text-[22px] leading-none text-highlight tabular-nums">{place + 1}</span>}
                      </label>
                    </li>
                  );
                })}
              </ul>
            </div>
            {welcome.essays.length > 0 && (
              <div className="grid gap-1.5">
                <Label htmlFor="welcome_heading">Line above them</Label>
                <Input id="welcome_heading" value={welcome.heading} maxLength={WELCOME_MAX.heading} placeholder="Leave empty for none" onChange={(e) => change({ heading: e.target.value })} />
              </div>
            )}
          </div>
        )}
      </Section>
      <Section title="Preview">
        <div className="grid gap-5 pt-4">
          <EmailPreview html={preview} />
          <SendTestEmail to={testTo} what={() => ({ welcome })} />
        </div>
      </Section>
      {dirty && (
        <SaveBar
          saving={saving}
          onSave={save}
          onDiscard={() => {
            setWelcome(saved);
            setNote(null);
          }}
        />
      )}
    </>
  );
}
