import type { Metadata } from "next";
import { AppHeader } from "@/components/app-header";
import { LetterButton } from "@/components/letter-button";
import { config } from "@/lib/config";
import { getProfile } from "@/lib/profile";

export const dynamic = "force-dynamic";
// the address holds the reader's own token: keep it out of search and out of referrers
export const metadata: Metadata = { title: "Letters from readers", robots: { index: false }, referrer: "no-referrer" };

export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const profile = getProfile();
  return (
    <>
      <AppHeader handle={config.displayHandle} me={profile} bare folio={{ section: "Letters from readers" }} />
      <main className="flex min-h-[calc(100dvh-60px)] items-center justify-center px-5">
        <LetterButton kind="no-more" token={token} name={profile.name} />
      </main>
    </>
  );
}
