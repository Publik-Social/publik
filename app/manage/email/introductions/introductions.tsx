"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { deleteIntroductionAction, setIntroductionsAction, showIntroductionAction } from "@/app/introduce/actions";
import { CopyLink } from "@/components/copy-link";
import { Empty, Row, Section } from "@/components/setting-parts";
import { SwitchRow } from "@/components/switch-row";
import { Person } from "@/components/person";
import { ToNewsletter } from "@/components/to-newsletter";
import { Button, buttonVariants } from "@/components/ui/button";
import type { Introduction } from "@/lib/introduction-shape";

export function Introductions({ on, all, link }: { on: boolean; all: Introduction[]; link: string }) {
  const router = useRouter();
  const [busy, start] = useTransition();
  const [sure, setSure] = useState<string | null>(null);
  const run = (work: Promise<void>) =>
    start(async () => {
      await work.catch(() => {});
      setSure(null);
      router.refresh();
    });
  return (
    <>
      <SwitchRow name="on" checked={on} disabled={busy} onChange={(next) => run(setIntroductionsAction(next))} title="Readers can introduce you" description="They write why a friend should read you, and get a page to send. Nothing shows before you’ve said yes." />
      {on && (
        <Row title={link.replace(/^https?:\/\//, "")} help="Send this to readers you know. People who comment or support you find it under your essays.">
          <CopyLink link={link} label="Copy link" variant="secondary" />
        </Row>
      )}
      <Section title="From readers">
        {all.length === 0 ? (
          <Empty>Nobody has introduced you yet.</Empty>
        ) : (
          <ul className="divide-y">
            {all.map((i) => (
              <li key={i.id} className="py-6">
                <p className="font-serif text-[24px] leading-[1.25] tracking-[-0.015em] text-pretty break-words whitespace-pre-line">{i.words}</p>
                <Person className="mt-3.5" src={i.face ? `/r/${i.id}/face` : null} name={i.name} line={[i.about, i.url && new URL(i.url).hostname].filter(Boolean).join(" · ")} />
                                <p className="mt-2.5 text-[13.5px] leading-5 break-words text-muted-foreground">
                  {i.essay && `Says to read ${i.essay.title} first. `}
                  {i.email}
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {i.state === "waiting" ? (
                    <Button type="button" size="sm" disabled={busy} onClick={() => run(showIntroductionAction(i.id))}>
                      Show it
                    </Button>
                  ) : (
                    <Link href={`/r/${i.id}`} className={buttonVariants({ size: "sm", variant: "secondary" })}>
                      See its page
                    </Link>
                  )}
                  {i.state === "shown" && i.may_meet && <ToNewsletter what="reader" id={i.id} />}
                  <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => (sure === i.id ? run(deleteIntroductionAction(i.id)) : setSure(i.id))}>
                    {sure === i.id ? "Press again to delete" : "Delete"}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </>
  );
}
