import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { Minus, Plus, X } from "lucide-react";
import { Sheet } from "@/components/sheet";
import { Button } from "@/components/ui/button";
import { PAPERS, type PaperKind } from "@/lib/events/paper";
import { placed, type Spot } from "@/lib/events/spot";

/**
 * What every screen about events is made of: an
 * event looks the same wherever it is shown, and there are two sizes of serif
 * for names and two of sans for the rest. Nothing else.
 */
export const T1 = "font-serif text-[32px] leading-[1.1] tracking-[-0.018em] text-balance break-words";
export const T2 = "font-serif text-[22px] leading-[1.2] tracking-[-0.01em]";
export const B = "text-[16px] leading-[1.5]";
export const S = "text-[14px] leading-[1.45] text-muted-foreground";
export const label = "text-[14px] font-semibold";
export const bigButton = "h-12 w-full";

/** What a list or a header needs to know about an event, worked out on the server. */
export type EventCard = {
  href: string;
  title: string;
  /** "Thursday 21 January, 18:30" */
  when: string;
  place: string;
  photo: string | null;
  spot: Spot;
  /** the photo is a paper picture */
  paper: PaperKind | null;
  day: number;
  month: string;
  /** "Cancelled", "Full" */
  note?: string | null;
};

/** Her photo cut at its spot; a paper picture whole, on its own colour. */
const shown = (spot: Spot, paper: PaperKind | null) => (paper ? { background: PAPERS[paper].ground, objectFit: "contain" as const } : placed(spot));

/** The top of an event: her photo or paper picture, or the date on warm paper. */
export function Cover({ photo, spot, paper = null, day, month, tall = false }: { photo: string | null; spot: Spot; paper?: PaperKind | null; day: number | string; month: string; /** as on the event's own page */ tall?: boolean }) {
  const size = tall ? "h-[200px] lg:h-[400px]" : "h-[200px] lg:h-[320px]";
  // eslint-disable-next-line @next/next/no-img-element
  if (photo) return <img src={photo} alt="" style={shown(spot, paper)} className={`w-full rounded-[16px] bg-muted object-cover ${size}`} />;
  return (
    <div className={`flex w-full flex-col items-center justify-center rounded-[16px] bg-warm pt-2 font-serif text-foreground ${size}`} aria-hidden>
      <span className={`flex h-[.73em] items-start leading-[0.73] font-light tracking-[-0.05em] ${tall ? "text-[138px] lg:text-[280px]" : "text-[138px] lg:text-[220px]"}`}>
        <span className="translate-y-[.1em]">{day}</span>
      </span>
      <span className={`${T2} mt-4 ${tall ? "lg:mt-7" : "lg:mt-5"}`}>{month}</span>
    </div>
  );
}

function Thumb({ photo, spot, paper, day }: { photo: string | null; spot: Spot; paper: PaperKind | null; day: number }) {
  // the words would be too small to read: a slip of the same paper with the day
  if (paper) {
    return (
      <span className="flex size-16 shrink-0 items-center justify-center rounded-[12px]" style={{ background: PAPERS[paper].ground }} aria-hidden>
        <span className="flex size-[42px] -rotate-3 items-center justify-center bg-[#F6EEE0] font-serif text-[25px] leading-none tracking-[-0.03em] text-[#141210]" style={{ boxShadow: `3px 3px 0 ${PAPERS[paper].shade}` }}>
          <span className="translate-y-[2px]">{day}</span>
        </span>
      </span>
    );
  }
  // eslint-disable-next-line @next/next/no-img-element
  if (photo) return <img src={photo} alt="" loading="lazy" style={placed(spot)} className="size-16 shrink-0 rounded-[12px] bg-muted object-cover" />;
  return (
    <span className="flex size-16 shrink-0 items-center justify-center rounded-[12px] bg-warm font-serif text-[32px] leading-none tracking-[-0.03em] text-foreground" aria-hidden>
      <span className="translate-y-[2px]">{day}</span>
    </span>
  );
}

/** An event in a list: always the same row. */
export function EventLine({ event }: { event: EventCard }) {
  return (
    <div className="flex items-center gap-4">
      <Thumb photo={event.photo} spot={event.spot} paper={event.paper} day={event.day} />
      <div className="min-w-0 flex-1">
        <h3 className={`${T2} line-clamp-2 break-words`}>{event.title}</h3>
        <p className={S}>
          {event.note && <span className="font-semibold text-foreground">{event.note}. </span>}
          {event.when}
          <br />
          {event.place}
        </p>
      </div>
    </div>
  );
}

export function Status({ children, bad = false }: { children: ReactNode; bad?: boolean }) {
  return <p className={`mb-1 text-[14px] leading-[1.45] font-semibold ${bad ? "text-destructive" : "text-highlight"}`}>{children}</p>;
}

export function Fact({ icon: Icon, main, more }: { icon: LucideIcon; main: ReactNode; more?: ReactNode }) {
  return (
    <div className="flex gap-3">
      <Icon className="mt-[3px] size-[18px] shrink-0 text-muted-foreground" strokeWidth={1.6} aria-hidden />
      <div className="min-w-0">
        <p className={`${B} font-medium break-words`}>{main}</p>
        {more && <p className={`${S} break-words`}>{more}</p>}
      </div>
    </div>
  );
}

export function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="border-t py-4">
      <h2 className={label}>{title}</h2>
      <div className={`${B} mt-1 break-words whitespace-pre-line text-ink-2`}>{children}</div>
    </section>
  );
}

/** A sheet with a title and a cross; long ones scroll inside. */
export function EventSheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <Sheet label={title} onClose={onClose}>
      <div className="relative">
        <button type="button" aria-label="Close" onClick={onClose} className="absolute -top-2 -right-2 z-10 flex size-11 items-center justify-center rounded-lg text-ink-2 hover:bg-muted">
          <X className="size-5" strokeWidth={1.6} />
        </button>
        <div className="-m-1 grid grid-cols-1 max-h-[80dvh] gap-4 overflow-y-auto p-1 sm:p-2">
          <h2 className={`${T2} pr-10`}>{title}</h2>
          {children}
        </div>
      </div>
    </Sheet>
  );
}

export function Field({ label: name, hint, error, children }: { label: string; hint?: ReactNode; error?: string | null; children: ReactNode }) {
  return (
    <label className="block min-w-0">
      <span className={`mb-1.5 block ${label}`}>{name}</span>
      {children}
      {error ? (
        <span role="alert" className="mt-1.5 block text-[14px] leading-[1.45] font-medium text-destructive">
          {error}
        </span>
      ) : (
        hint && <span className={`${S} mt-1.5 block`}>{hint}</span>
      )}
    </label>
  );
}

export function Problem({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="text-[14px] leading-[1.45] font-medium text-destructive">
      {children}
    </p>
  );
}

/** How many people, with a minus and a plus. */
export function HowMany({ name = "How many, with you", value, max = 20, onChange }: { name?: string; value: number; max?: number; onChange: (n: number) => void }) {
  return (
    <div className="flex items-center justify-between gap-4" role="group" aria-label={name}>
      <span className={label}>{name}</span>
      <div className="flex items-center gap-2">
        <Button type="button" variant="secondary" size="icon-lg" aria-label="One fewer" disabled={value <= 1} onClick={() => onChange(value - 1)}>
          <Minus strokeWidth={1.7} />
        </Button>
        <span className={`${B} w-8 text-center font-medium tabular-nums`} aria-live="polite">
          {value}
        </span>
        <Button type="button" variant="secondary" size="icon-lg" aria-label="One more" disabled={value >= max} onClick={() => onChange(value + 1)}>
          <Plus strokeWidth={1.7} />
        </Button>
      </div>
    </div>
  );
}

/** One of a few answers, all in view. */
export function Pick<T extends string>({ name, options, value, onChange }: { name: string; options: [T, string][]; value: T | null; onChange: (v: T) => void }) {
  return (
    <div role="radiogroup" aria-label={name} className="grid auto-cols-fr grid-flow-col rounded-lg bg-muted p-[3px]">
      {options.map(([v, words]) => (
        <label
          key={v}
          className={`flex h-11 cursor-pointer items-center justify-center rounded-[9px] px-1 text-center text-[14px] leading-tight font-medium transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring ${
            v === value ? "bg-card text-foreground ring-1 ring-border" : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <input type="radio" name={name} value={v} checked={v === value} onChange={() => onChange(v)} className="sr-only" />
          {words}
        </label>
      ))}
    </div>
  );
}
