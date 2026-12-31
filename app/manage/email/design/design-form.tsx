"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { EmailPreview } from "@/components/email-preview";
import { SendTestEmail } from "@/components/send-test-email";
import { Message, Section } from "@/components/setting-parts";
import { SaveBar } from "@/components/setting-controls";
import { SwitchRow } from "@/components/switch-row";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { LETTERINGS, LOOKS, MARKERS, OWN_HTML_MAX, SIGN_OFF_MAX, STARTER_HTML, TINTS, type EmailDesign, type Lettering, type Look, type Tint } from "@/lib/email/design";
import { previewEmailAction, saveEmailDesignAction, type Preview } from "./actions";

const entries = <K extends string, V>(o: Record<K, V>) => Object.entries(o) as [K, V][];
const same = (a: EmailDesign, b: EmailDesign) => JSON.stringify(a) === JSON.stringify(b);
const MARKS = { ok: "✓", fixed: "↻", bad: "!" };

/** Pick a design or bring one. The preview follows; nothing changes for readers until she saves. */
export function DesignForm({ saved: first, savedHtml, testTo, creatorPage }: { saved: EmailDesign; savedHtml: string; testTo: string; /** where to get Creator, for those without it */ creatorPage: string | null }) {
  const router = useRouter();
  const [saved, setSaved] = useState({ design: first, html: savedHtml });
  const [design, setDesign] = useState(first);
  const [html, setHtml] = useState(savedHtml);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [note, setNote] = useState<{ bad: boolean; text: string } | null>(null);
  const [saving, startSaving] = useTransition();
  const file = useRef<HTMLInputElement>(null);
  const own = design.look === "own";
  const dirty = !same(design, saved.design) || (own && html !== saved.html);
  const change = (next: Partial<EmailDesign>) => {
    setNote(null);
    setDesign((d) => ({ ...d, ...next }));
  };

  // a moment after the last change; an answer that comes late is dropped
  useEffect(() => {
    let current = true;
    const t = setTimeout(() => {
      void previewEmailAction({ design, html: own ? html : "" }).then(
        (p) => current && setPreview(p),
        () => {},
      );
    }, 250);
    return () => {
      current = false;
      clearTimeout(t);
    };
  }, [design, html, own]);

  const save = () =>
    startSaving(async () => {
      const r = await saveEmailDesignAction(design, html).catch(() => null);
      if (!r) return setNote({ bad: true, text: "That didn’t save. Try again." });
      if (!r.ok) {
        return setNote({ bad: true, text: r.error === "long" ? "That HTML is too long. Keep it under 200 KB." : "Put {{essay}} where the essay should go, then save again." });
      }
      setHtml(r.html);
      setSaved({ design, html: r.html });
      setNote(
        r.missing
          ? { bad: true, text: `Saved, but ${r.missing === 1 ? "one picture" : `${r.missing} pictures`} couldn’t be copied here, so ${r.missing === 1 ? "it’s" : "they’re"} left out of your emails.` }
          : { bad: false, text: "Saved. Your next essay goes out like this." },
      );
      router.refresh();
    });

  async function open(picked: File | undefined) {
    if (!picked) return;
    if (picked.size > OWN_HTML_MAX) return setNote({ bad: true, text: "That file is too long. Keep it under 200 KB." });
    setNote(null);
    setHtml(await picked.text());
  }

  return (
    <>
      {note && <Message bad={note.bad}>{note.text}</Message>}
      <div role="radiogroup" aria-label="Design" className="grid gap-2 sm:grid-cols-2">
        {entries<Look, (typeof LOOKS)[Look]>(LOOKS).map(([key, { name, line }]) => (
          <label
            key={key}
            className={`relative cursor-pointer rounded-(--r-media) border bg-card px-4 py-3 transition-colors has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/35 ${design.look === key ? "border-foreground ring-1 ring-foreground" : "hover:bg-muted/40"}`}
          >
            <input type="radio" name="look" checked={design.look === key} onChange={() => change({ look: key })} className="sr-only" />
            <span className="block font-serif text-[20px] leading-tight tracking-[-0.012em]">{name}</span>
            <span className="mt-1 block text-xs text-muted-foreground">{line}</span>
          </label>
        ))}
      </div>

      {own ? (
        <Section title="Your HTML">
          <p className="pt-4 text-sm text-ink-2">Publik fills in the words where you put these markers. Only the first one is a must.</p>
          <p className="mt-2 flex flex-wrap gap-1.5">
            {MARKERS.map((m) => (
              <code key={m} className="rounded-md bg-muted px-1.5 py-0.5 font-mono text-[12.5px]">{`{{${m}}}`}</code>
            ))}
          </p>
          <Textarea
            aria-label="Your email HTML"
            spellCheck={false}
            value={html}
            maxLength={OWN_HTML_MAX}
            onChange={(e) => {
              setNote(null);
              setHtml(e.target.value);
            }}
            className="mt-4 field-sizing-fixed h-[320px] font-mono sm:text-[13px]"
          />
          <div className="mt-3 flex flex-wrap gap-2">
            <input ref={file} type="file" accept=".html,.htm,text/html" className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => void open(e.target.files?.[0]).finally(() => (e.target.value = ""))} />
            <Button type="button" variant="secondary" size="sm" onClick={() => file.current?.click()}>
              Upload a file
            </Button>
            {html !== STARTER_HTML && (
              <Button type="button" variant="ghost" size="sm" onClick={() => setHtml(STARTER_HTML)}>
                Use our example
              </Button>
            )}
          </div>
          {preview && preview.findings.length > 0 && (
            <ul aria-live="polite" className="mt-4 grid gap-1.5 text-sm">
              {preview.findings.map((f) => (
                <li key={f.text} className={`flex gap-2.5 ${f.kind === "bad" ? "font-medium text-destructive" : "text-ink-2"}`}>
                  <span aria-hidden className="w-3 shrink-0 text-center">
                    {MARKS[f.kind]}
                  </span>
                  {f.text}
                </li>
              ))}
            </ul>
          )}
        </Section>
      ) : (
        <Section title="Details">
          <div className="grid gap-5 pt-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-sm font-medium">Colour</span>
              <div role="radiogroup" aria-label="Colour" className="flex gap-2">
                {entries<Tint, (typeof TINTS)[Tint]>(TINTS).map(([key, t]) => (
                  <label
                    key={key}
                    title={t.name}
                    className={`relative size-9 cursor-pointer rounded-full border border-field-border ring-offset-2 ring-offset-background has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring ${design.tint === key ? "ring-2 ring-foreground" : ""}`}
                    style={{ background: t.light }}
                  >
                    <input type="radio" name="tint" aria-label={t.name} checked={design.tint === key} onChange={() => change({ tint: key })} className="sr-only" />
                  </label>
                ))}
              </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-sm font-medium">Lettering</span>
              <div role="radiogroup" aria-label="Lettering" className="flex gap-0.5 rounded-lg bg-muted p-1">
                {entries<Lettering, string>(LETTERINGS).map(([key, name]) => (
                  <label
                    key={key}
                    className={`relative flex h-8 cursor-pointer items-center rounded-md px-3 text-[14px] has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring ${key === "serif" ? "font-serif text-[16px]" : "font-medium"} ${design.lettering === key ? "bg-card text-foreground ring-1 ring-border" : "text-muted-foreground hover:text-foreground"}`}
                  >
                    <input type="radio" name="lettering" checked={design.lettering === key} onChange={() => change({ lettering: key })} className="sr-only" />
                    {name}
                  </label>
                ))}
              </div>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="sign_off">Your words at the end</Label>
              <Textarea id="sign_off" value={design.signOff} maxLength={SIGN_OFF_MAX} placeholder="Leave empty for none" onChange={(e) => change({ signOff: e.target.value })} />
              <p className="text-xs text-muted-foreground">They come after every essay, signed with your first name.</p>
            </div>
          </div>
        </Section>
      )}

      <Section title="Publik’s mark">
        <div className="grid gap-2 pt-4">
          <SwitchRow
            plain
            name="credit"
            checked={design.credit || creatorPage !== null}
            disabled={creatorPage !== null}
            onChange={(credit) => change({ credit })}
            title="Show the Publik logo"
            description="At the bottom of essays and invitations. Receipts and confirmations only have a line."
          />
          {creatorPage && (
            <p className="text-xs text-muted-foreground">
              You can turn it off with{" "}
              <Link href={creatorPage} className="underline underline-offset-2">
                Creator
              </Link>
              .
            </p>
          )}
        </div>
      </Section>

      <Section title="Preview">
        <div className="grid gap-5 pt-4">
          <EmailPreview html={preview?.html ?? null} />
          {own && preview && !preview.usable && <p className="text-xs text-muted-foreground">This is the Journal design, until yours has a place for the essay.</p>}
          <SendTestEmail to={testTo} what={() => ({ design, html: own ? html : "" })} />
        </div>
      </Section>
      {dirty && (
        <SaveBar
          saving={saving}
          onSave={save}
          onDiscard={() => {
            setDesign(saved.design);
            setHtml(saved.html);
            setNote(null);
          }}
        />
      )}
    </>
  );
}
