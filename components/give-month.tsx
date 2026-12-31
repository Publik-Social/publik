"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { giveMonthAction } from "@/app/month/actions";
import { CopyLink } from "@/components/copy-link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Month } from "@/lib/support/months";

const day = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" });

/** On a supporter's own page: three cards, one for each friend. They need the supporter's name once. */
export function GiveMonth({ token, first, months, pictures, origin }: { token: string; first: string; months: Month[]; pictures: (string | null)[]; origin: string }) {
  const router = useRouter();
  const [name, setName] = useState(months.at(-1)?.giver ?? "");
  const [said, setSaid] = useState<"name" | "none" | "failed" | null>(null);
  const [busy, start] = useTransition();
  return (
    <section aria-label="Give a friend a month">
      <h2 className="font-serif text-[36px] leading-[1.02] tracking-[-0.026em] text-balance sm:text-[48px]">Give a friend a month</h2>
      <p className="mt-2.5 font-serif text-[18px] leading-[1.45] text-ink-2 sm:text-[19px]">Three friends a year can read everything {first} writes. They pay nothing, and it ends by itself.</p>
      {months.length < pictures.length && (
        <form
          className="mt-5 flex max-w-[460px] flex-wrap items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            start(async () => {
              const r = await giveMonthAction(token, name).catch(() => "failed" as const);
              setSaid(r === "ok" ? null : r);
              if (r === "ok") router.refresh();
            });
          }}
        >
          <Input className="w-auto flex-1 basis-[170px]" aria-label="Your name, so they know who it’s from" placeholder="Your name, for the card" autoComplete="name" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
          <Button type="submit" size="lg" disabled={busy || !name.trim()}>
            Make my cards
          </Button>
          {said && (
            <p role="alert" className="w-full text-[13.5px] text-destructive">
              {said === "name" ? "Write your name, without a web address in it." : said === "none" ? "You’ve given all three this year." : "That didn’t work. Try again in a moment."}
            </p>
          )}
        </form>
      )}
      <ul className="mt-6 grid gap-4 sm:mt-7 sm:grid-cols-3 sm:gap-6">
        {pictures.map((picture, i) => {
          const m = months[i];
          const over = m?.ends_at != null && new Date(m.ends_at) <= new Date();
          return (
            <li key={m?.id ?? i} className={`overflow-hidden rounded-[20px] bg-card shadow-[0_1px_2px_rgb(15_29_54/0.08),0_10px_26px_rgb(15_29_54/0.07)] ${picture ? "grid grid-cols-[118px_1fr] sm:block" : ""}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {picture && <img src={`/api/media/${picture}`} alt="" className={`h-32 w-full bg-muted object-cover sm:h-[220px] ${m && !m.started_at ? "" : "opacity-55"}`} />}
              <div className="flex min-h-[128px] flex-col justify-center sm:justify-start px-5 py-4 sm:px-6 sm:py-5">
                <p className="font-serif text-[24px] leading-[1.15] tracking-[-0.018em] sm:text-[27px]">{!m ? "For a friend" : !m.started_at ? `From ${m.giver.split(/\s+/)[0]}` : over ? "It’s been read" : "Being read"}</p>
                {m?.started_at ? (
                  <p className="mt-1.5 text-[14px] text-muted-foreground">Until {day(m.ends_at!)}</p>
                ) : m ? (
                  <span className="mt-3">
                    <CopyLink link={`${origin}/month/${m.token}`} label="Copy the link" variant="secondary" />
                  </span>
                ) : (
                  <p className="mt-1.5 text-[14px] text-muted-foreground">One month, to one person</p>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
