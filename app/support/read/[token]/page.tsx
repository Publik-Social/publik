import type { Metadata } from "next";
import { AppHeader } from "@/components/app-header";
import { ReadingDoor } from "@/components/reading-door";
import { config } from "@/lib/config";
import { getProfile } from "@/lib/profile";

export const dynamic = "force-dynamic";
// the address is a way in: keep it out of search and out of referrers
export const metadata: Metadata = { title: "Read on", robots: { index: false }, referrer: "no-referrer" };

/** /support/read/<token>: the link a supporter asked for by email. */
export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const profile = getProfile();
  return (
    <>
      <AppHeader handle={config.displayHandle} me={profile} bare folio={{ section: "For supporters" }} />
      <main className="flex min-h-[calc(100dvh-60px)] items-center justify-center px-5">
        <ReadingDoor by="link" token={token} first={profile.name.split(/\s+/)[0]} />
      </main>
    </>
  );
}
