"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, X } from "lucide-react";
import { EssayThumb } from "@/components/essay-thumb";
import { Empty, Message, Section } from "@/components/setting-parts";
import { SwitchRow } from "@/components/switch-row";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { SERIES_MAX, type SeriesForm as Form } from "@/lib/series-shape";
import { deleteSeriesAction, saveSeriesAction } from "../actions";

/** Its name, a line about it, and the essays in it, in order. */
export function SeriesForm({ id, saved, choices, open }: { id: string | null; saved: Form; choices: { id: string; title: string; draft: boolean; cover: string | null }[]; open: string | null }) {
  const router = useRouter();
  const [form, setForm] = useState(saved);
  const [note, setNote] = useState<{ bad: boolean; text: string } | null>(null);
  const [sure, setSure] = useState(false);
  const [busy, start] = useTransition();
  const change = (next: Partial<Form>) => {
    setNote(null);
    setForm((f) => ({ ...f, ...next }));
  };
  const inIt = form.essays.flatMap((e) => choices.find((c) => c.id === e) ?? []);
  const rest = choices.filter((c) => !form.essays.includes(c.id));
  const ordered = form.kind !== "subject";
  const move = (at: number, by: number) => {
    const essays = inIt.map((e) => e.id);
    const [one] = essays.splice(at, 1);
    essays.splice(at + by, 0, one);
    change({ essays });
  };

  const save = () =>
    start(async () => {
      const r = await saveSeriesAction(id, form).catch(() => null);
      if (!r?.ok) return setNote({ bad: true, text: r?.error === "name" ? "Give it a name first." : "That didn’t save. Try again." });
      setNote({ bad: false, text: "Saved." });
      if (id) router.refresh();
      else router.replace(`/manage/essays/series/${r.id}`);
    });

  return (
    <>
      {note && <Message bad={note.bad}>{note.text}</Message>}
      <div className="grid gap-5">
        <div className="grid gap-1.5">
          <Label htmlFor="series_name">Name</Label>
          <Input id="series_name" value={form.name} maxLength={SERIES_MAX.name} onChange={(e) => change({ name: e.target.value })} />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="series_line">What it&rsquo;s about</Label>
          <Textarea id="series_line" value={form.line} maxLength={SERIES_MAX.line} rows={2} onChange={(e) => change({ line: e.target.value })} />
        </div>
        {form.kind !== "start" && (
          <SwitchRow name="ordered" checked={ordered} onChange={(on) => change({ kind: on ? "series" : "subject" })} title="Read in order" description="Each essay says which part it is and leads to the next. Off, the newest comes first." />
        )}
      </div>
      <Section title={form.kind === "start" ? "Give somebody new these" : "In it"}>
        {inIt.length === 0 ? (
          <Empty>{form.kind === "start" ? "Choose a few below. The first three show on your page." : "Choose essays below. A draft can be in it, and shows once it’s published."}</Empty>
        ) : (
          <ol className="divide-y">
            {inIt.map((e, i) => (
              <li key={e.id} className="flex min-h-[68px] items-center gap-1 py-2.5">
                {ordered && <span className="w-8 shrink-0 font-serif text-[24px] leading-none text-highlight tabular-nums">{i + 1}</span>}
                <EssayThumb cover={e.cover} />
                <span className="min-w-0 flex-1 font-serif text-[19px] leading-[1.2] tracking-[-0.01em]">
                  {e.title}
                  {e.draft && <span className="ml-2 font-sans text-xs text-muted-foreground">Draft</span>}
                </span>
                {ordered && (
                  <>
                    <Button type="button" size="icon-sm" variant="ghost" disabled={i === 0} aria-label={`Move ${e.title} up`} onClick={() => move(i, -1)}>
                      <ArrowUp />
                    </Button>
                    <Button type="button" size="icon-sm" variant="ghost" disabled={i === inIt.length - 1} aria-label={`Move ${e.title} down`} onClick={() => move(i, 1)}>
                      <ArrowDown />
                    </Button>
                  </>
                )}
                <Button type="button" size="icon-sm" variant="ghost" aria-label={`Take ${e.title} out`} onClick={() => change({ essays: form.essays.filter((x) => x !== e.id) })}>
                  <X />
                </Button>
              </li>
            ))}
          </ol>
        )}
      </Section>
      {rest.length > 0 && (
        <Section title="Your essays">
          <ul className="max-h-[420px] divide-y overflow-y-auto">
            {rest.map((e) => (
              <li key={e.id} className="flex min-h-[68px] items-center gap-3 py-2.5">
                <EssayThumb cover={e.cover} />
                <span className="min-w-0 flex-1 font-serif text-[19px] leading-[1.2] tracking-[-0.01em]">
                  {e.title}
                  {e.draft && <span className="ml-2 font-sans text-xs text-muted-foreground">Draft</span>}
                </span>
                <Button type="button" size="sm" variant="secondary" aria-label={`Add ${e.title}`} onClick={() => change({ essays: [...form.essays, e.id] })}>
                  Add
                </Button>
              </li>
            ))}
          </ul>
        </Section>
      )}
      <div className="flex flex-wrap items-center gap-2 border-t pt-5">
        <Button type="button" onClick={save} disabled={busy}>
          {busy ? "One moment…" : "Save"}
        </Button>
        {open && (
          <Link href={open} className={buttonVariants({ variant: "secondary" })}>
            See the page
          </Link>
        )}
        {id && (
          <Button type="button" variant="ghost" className="ml-auto" disabled={busy} onClick={() => (sure ? start(() => deleteSeriesAction(id)) : setSure(true))}>
            {sure ? "Delete it? The essays stay" : "Delete"}
          </Button>
        )}
      </div>
    </>
  );
}
