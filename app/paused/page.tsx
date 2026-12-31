import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { logoutAction } from "@/app/actions";
import { AppHeader } from "@/components/app-header";
import { NeedHelp } from "@/components/need-help";
import { Button, buttonVariants } from "@/components/ui/button";
import { isAuthed } from "@/lib/auth";
import { communityOffer } from "@/lib/community";
import { config } from "@/lib/config";
import { hostedBy } from "@/lib/email/config";
import { isPaused } from "@/lib/paused";
import { getProfile } from "@/lib/profile";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Paused", robots: { index: false }, referrer: "no-referrer" };

/** All the owner sees while the plan has ended (lib/paused.ts): download, or start again. */
export default async function PausedPage() {
  if (!isPaused()) redirect("/");
  if (!(await isAuthed())) redirect("/login");
  const account = communityOffer()?.url.replace(/#.*$/, "");
  return (
    <>
      <AppHeader handle={config.displayHandle} me={getProfile()} bare folio={{ section: "Paused" }} />
      <main className="flex min-h-[calc(100dvh-60px)] items-center justify-center px-5">
        <div className="surface flex w-full max-w-md flex-col gap-5 p-7">
          <div>
            <h1 className="font-serif text-[30px] leading-[1.15] tracking-[-0.02em]">Your Publik is paused</h1>
            <p className="mt-2 text-[15px] text-ink-2">
              Nobody else can see it right now, but everything is still here. You can download it all, or start again where you left off.
              {account ? ` Your account page at ${hostedBy()} shows how long we keep it.` : ""}
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            {account && (
              <a href={account} className={buttonVariants()}>
                Start it again
              </a>
            )}
            <a href="/api/export" download className={buttonVariants({ variant: "secondary" })}>
              Download everything
            </a>
          </div>
          <p className="text-xs text-muted-foreground">After you start again, it takes a minute or two before your Publik is back.</p>
          <form action={logoutAction}>
            <Button type="submit" variant="ghost" size="sm" className="-ml-3.5">
              Log out
            </Button>
          </form>
          <NeedHelp className="border-t pt-4" />
        </div>
      </main>
    </>
  );
}
