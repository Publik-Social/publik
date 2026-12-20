import Link from "next/link";
import { site } from "@/lib/site";

/** publik.social's own masthead: the wordmark, two links and the way in. */
export function SiteHeader({ cta = true }: { cta?: boolean }) {
  return (
    <header className="mx-auto flex h-[76px] max-w-[1240px] items-center justify-between px-5 sm:px-[4vw]">
      <Link href="/" className="font-display text-[30px] leading-none tracking-[-0.02em]">
        Publik
      </Link>
      {cta && (
        <nav className="flex items-center gap-[22px] text-[14.5px]">
          <Link href="/#address" className="text-ink-2 max-md:hidden">How it works</Link>
          <Link href="/#pricing" className="text-ink-2 max-md:hidden">Pricing</Link>
          <Link href="/start" className="flex h-10 items-center rounded-full bg-primary px-5 font-medium text-primary-foreground transition hover:bg-primary/90">
            Start your Publik
          </Link>
        </nav>
      )}
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="mx-auto mt-[clamp(72px,10vw,150px)] max-w-[1240px] px-5 pb-16 sm:px-[4vw]">
      <div className="grid gap-10 border-t border-foreground pt-10 md:grid-cols-[1fr_2fr]">
        <p className="font-display text-[34px] leading-none tracking-[-0.02em]">Publik</p>
        <div className="space-y-3 text-[14.5px] leading-relaxed text-ink-2">
          <p>
            Free software from Stockholm. No ads, no cookies, no trackers.{" "}
            <a href="https://github.com/annaloverus/publik" className="text-foreground underline underline-offset-4">Source on GitHub</a>.
          </p>
          <p className="text-muted-foreground">
            Sample people and photos from Unsplash: Anna Mould, Sindy Süssengut, Sadiq Abdulmalik, Rapha Wilde, Haotian Zheng, Joey Zhou, Bruno Guerrero.
          </p>
        </div>
      </div>
    </footer>
  );
}

export const kicker = "font-mono text-[11px] font-medium tracking-[0.06em] uppercase";
export const priceLine = () => `€${site.priceLabel} a month after ${site.trialDays} free days, or free if you run it yourself.`;
