import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AppHeader } from "@/components/app-header";
import { isAuthed } from "@/lib/auth";
import { config } from "@/lib/config";
import { getProfile } from "@/lib/profile";
import { FirstPhoto } from "./first-photo";

export const metadata: Metadata = { title: "Add a photo" };

/** Right after setup: a photo, or not, and then the feed. Everything else waits in Settings. */
export default async function WelcomePage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  if (!(await isAuthed())) redirect("/login");
  const profile = getProfile();
  if (profile.avatarUrl) redirect("/");
  const { error } = await searchParams;
  return (
    <>
      <AppHeader handle={config.displayHandle} me={profile} bare folio={{ section: "Welcome" }} />
      <main className="mx-auto flex w-full max-w-[424px] flex-col gap-8 px-5 py-10 sm:py-14">
        <div className="flex flex-col gap-2">
          <h1 className="font-display text-[34px] leading-[1.1] tracking-[-0.02em]">Add a photo</h1>
          <p className="text-muted-foreground">So people recognise you. A drawing or your cat works too.</p>
        </div>
        <FirstPhoto name={profile.name} handle={config.displayHandle} failed={error === "photo"} />
        <p className="text-center text-[13.5px] text-muted-foreground">
          New to all this?{" "}
          <Link href="/settings/how" className="text-foreground underline underline-offset-4">How Publik works</Link>
        </p>
      </main>
    </>
  );
}
