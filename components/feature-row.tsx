"use client";

import Link from "next/link";
import { useState, useTransition, type ReactNode } from "react";
import { setFeatureAction } from "@/app/actions";
import { Ask } from "@/components/setting-controls";
import { rowHelp, rowTitle } from "@/components/setting-parts";
import { SwitchTrack } from "@/components/switch-row";
import { Button, buttonVariants } from "@/components/ui/button";
import type { Feature, FeatureState } from "@/lib/features";

/**
 * One feature in Settings > Features: a switch once it's set up, a "Set up"
 * button before that, and Manage while there is something to run.
 */
export function FeatureRow({
  feature,
  icon,
  title,
  about,
  state,
  status,
  offStatus = "Off. It isn’t on your page. Nothing is deleted.",
  setUp,
  manage,
  another,
  ask,
  closed = false,
  aside,
}: {
  feature: Feature;
  icon: ReactNode;
  title: string;
  /** what it is, until it's on */
  about: string;
  state: FeatureState;
  /** how it's going, while it's on */
  status: string;
  offStatus?: string;
  /** where setting it up starts; none when it can't be set up now */
  setUp?: string;
  manage?: string;
  /** beside Manage, to start one more */
  another?: { href: string; label: string };
  /** asked before it goes off; none when nobody would notice */
  ask?: { title: string; text: string };
  /** it can't be turned on now, only managed */
  closed?: boolean;
  /** instead of a button when it can't be set up yet */
  aside?: ReactNode;
}) {
  const [on, setOn] = useState(state === "on");
  const [asking, setAsking] = useState(false);
  const [failed, setFailed] = useState(false);
  const [pending, start] = useTransition();
  const turn = (next: boolean) => {
    setAsking(false);
    setFailed(false);
    setOn(next);
    start(async () => {
      const { ok } = await setFeatureAction(feature, next).catch(() => ({ ok: false }));
      if (!ok) {
        setOn(!next);
        setFailed(true);
      }
    });
  };
  const ready = state !== "none";
  const id = `feature-${feature}`;
  return (
    <div className="py-4">
      <div className="flex items-start gap-3">
        <span aria-hidden className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted text-ink-2 [&_svg]:size-[19px]">
          {icon}
        </span>
        <div className="min-w-0 flex-1">
          <label htmlFor={ready && !closed ? id : undefined} className={ready && !closed ? "cursor-pointer" : ""}>
            <span className={rowTitle}>{title}</span>
            <span className={rowHelp}>{!ready || closed ? (closed ? status : about) : on ? status : offStatus}</span>
          </label>
          {failed && (
            <p role="alert" className="mt-1 text-xs font-medium text-destructive">
              That didn&rsquo;t save. Try again.
            </p>
          )}
          {(manage || another) && (
            <div className="mt-2.5 flex flex-wrap gap-2">
              {manage && (
                <Link href={manage} className={buttonVariants({ variant: "secondary", size: "sm" })}>
                  Manage
                </Link>
              )}
              {another && (
                <Link href={another.href} className={buttonVariants({ variant: "secondary", size: "sm" })}>
                  {another.label}
                </Link>
              )}
            </div>
          )}
        </div>
        {closed ? null : ready ? (
          <label className="relative -m-2 flex shrink-0 cursor-pointer p-2">
            <input
              id={id}
              type="checkbox"
              role="switch"
              aria-label={title}
              checked={on}
              disabled={pending}
              onChange={(e) => (!e.target.checked && ask ? setAsking(true) : turn(e.target.checked))}
              className="peer sr-only"
            />
            <SwitchTrack />
          </label>
        ) : setUp ? (
          <Button asChild variant="secondary" size="sm">
            <Link href={setUp}>Set up</Link>
          </Button>
        ) : (
          aside
        )}
      </div>
      {asking && ask && <Ask title={ask.title} text={ask.text} yes="Turn off" no="Keep it on" onYes={() => turn(false)} onNo={() => setAsking(false)} />}
    </div>
  );
}
