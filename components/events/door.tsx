"use client";

import { useEffect, useOptimistic, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check } from "lucide-react";
import { hereAction } from "@/app/events/actions";
import { ActorAvatar } from "@/components/actor-avatar";
import { AddPerson } from "@/components/events/guest-list";
import { B, bigButton, EventSheet, Problem, S, T1 } from "@/components/events/parts";
import { Button } from "@/components/ui/button";

type Person = { id: string; name: string; people: number; here: number; message: string };

/** The list at the door. A press counts one in; the tick, once all of them are there, takes them out again. */
export function Door({ id, title, guests: saved, print }: { id: string; title: string; guests: Person[]; print: boolean }) {
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  const [failed, setFailed] = useState(false);
  const [, start] = useTransition();
  const [guests, mark] = useOptimistic(saved, (all: Person[], next: { id: string; here: number }) => all.map((g) => (g.id === next.id ? { ...g, here: next.here } : g)));
  useEffect(() => {
    if (print) window.print();
  }, [print]);
  const set = (g: Person, here: number) =>
    start(async () => {
      mark({ id: g.id, here });
      setFailed(false);
      try {
        await hereAction(id, g.id, here);
        router.refresh();
      } catch {
        setFailed(true);
      }
    });
  const total = guests.reduce((n, g) => n + g.people, 0);
  const here = guests.reduce((n, g) => n + g.here, 0);
  return (
    <>
      <h1 className={T1}>
        <span className="print:hidden">At the door</span>
        <span className="hidden print:inline">{title}</span>
      </h1>
      <p className={`${B} mt-1 mb-3 font-medium`} role="status">
        <span className="print:hidden">
          {here} of {total} are here
        </span>
        <span className="hidden print:inline">{total} coming</span>
      </p>
      {failed && <Problem>That didn’t save. Try again.</Problem>}
      <ul className="border-t">
        {guests.map((g) => (
          <li key={g.id} className="flex min-h-[68px] items-center gap-3 border-b py-2.5 print:min-h-0">
            <span className="hidden size-5 shrink-0 rounded border border-foreground print:block" aria-hidden />
            <span className="print:hidden">
              <ActorAvatar name={g.name} size={36} />
            </span>
            <div className="min-w-0 flex-1">
              <p className={`${B} font-medium break-words`}>{g.name}</p>
              <p className={`${S} print:hidden`}>{g.people > 1 ? `${g.here} of ${g.people} are here` : g.here ? "Here" : "Not here yet"}</p>
              {g.message && <p className={`${S} hidden break-words print:block`}>{g.message}</p>}
            </div>
            <span className={`${B} hidden print:block`}>{g.people === 1 ? "1 person" : `${g.people} people`}</span>
            <span className="print:hidden">
              {g.here >= g.people ? (
                <button
                  type="button"
                  onClick={() => set(g, 0)}
                  aria-label={`${g.name}: here. Press to take it back`}
                  className="flex size-11 items-center justify-center rounded-lg bg-tile text-highlight"
                >
                  <Check className="size-5" strokeWidth={2} />
                </button>
              ) : (
                <Button variant="secondary" size="lg" aria-label={`${g.name}: one more is here`} onClick={() => set(g, g.here + 1)}>
                  {g.people > 1 ? "1 more here" : "Here"}
                </Button>
              )}
            </span>
          </li>
        ))}
      </ul>
      {guests.length === 0 && <p className={`${S} py-4`}>Nobody has said yes yet.</p>}
      <Button size="lg" className={`${bigButton} mt-5 print:hidden`} onClick={() => setAdding(true)}>
        Add someone who just came
      </Button>
      {adding && (
        <EventSheet title="Who just came?" onClose={() => setAdding(false)}>
          <AddPerson id={id} byEmail={false} here onDone={() => setAdding(false)} />
        </EventSheet>
      )}
    </>
  );
}
