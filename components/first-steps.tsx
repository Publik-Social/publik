"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { ChevronRight, Download, Megaphone, Users } from "lucide-react";
import { hideFirstStepsAction } from "@/app/actions";
import type { FirstSteps as Steps } from "@/lib/first-steps";

/** A new Publik's three ways to start, in the feed until they're done or hidden (lib/first-steps). */
export function FirstSteps({ steps }: { steps: Steps }) {
  const [hidden, setHidden] = useState(false);
  const [, start] = useTransition();
  if (hidden) return null;
  return (
    <section aria-label="Start here" className="rounded-(--r-panel) border bg-card px-3.5 pt-3.5 pb-1">
      <div className="flex items-baseline justify-between gap-3 pb-3">
        <h2 className="font-display text-[22px] leading-none tracking-[-0.02em]">Start here</h2>
        <button
          type="button"
          onClick={() => {
            setHidden(true);
            start(() => hideFirstStepsAction());
          }}
          className="text-[13.5px] text-muted-foreground hover:text-foreground"
        >
          Hide
        </button>
      </div>
      {steps.people && <Step href="/packs" icon={<Users />} title="Find people to follow" text="Photographers, artists and others" />}
      {steps.import && <Step href="/settings/import" icon={<Download />} title="Bring your old posts" text="From Instagram, Facebook and others" />}
      {steps.tell && <Step href="/settings/import/tell" icon={<Megaphone />} title="Tell friends you’re here" text="A note and a picture, ready to share" />}
    </section>
  );
}

function Step({ href, icon, title, text }: { href: string; icon: React.ReactNode; title: string; text: string }) {
  return (
    <Link href={href} className="group flex items-center gap-3 border-t py-3">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-tile text-highlight [&_svg]:size-[19px] [&_svg]:stroke-[1.6]">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block font-serif text-[18px] leading-tight group-hover:text-highlight">{title}</span>
        <span className="mt-0.5 block text-[13.5px] text-muted-foreground">{text}</span>
      </span>
      <ChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground" strokeWidth={1.6} />
    </Link>
  );
}
