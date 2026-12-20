import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { site } from "@/lib/site";
import { SiteHeader } from "@/components/site/site-chrome";
import { StartForm } from "@/components/site/start-form";

export const metadata: Metadata = { title: "Start your Publik", robots: { index: false } };

export default function StartPage() {
  if (!site.enabled) notFound();
  return (
    <div className="min-h-screen pb-20">
      <SiteHeader cta={false} />
      <main className="mx-auto max-w-[560px] px-5">
        <h1 className="mt-10 mb-3.5 font-display text-[clamp(38px,7vw,56px)] leading-[1.04] tracking-[-0.025em]">
          Start your <i>Publik</i>
        </h1>
        <p className="mb-7 font-serif text-[20px] text-ink-2">
          {site.trialDays} days free, no card needed. Then €{site.priceLabel} a month, or stop any time.
        </p>
        <StartForm domain={site.hostedDomain} />
      </main>
    </div>
  );
}
