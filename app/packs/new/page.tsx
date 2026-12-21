import { redirect } from "next/navigation";
import { PageHead, frame, measure } from "@/components/page-frame";
import { PackEditor } from "@/components/pack-editor";
import { isAuthed } from "@/lib/auth";
import { packCandidates } from "@/lib/pack-candidates";
import { PacksHeader } from "@/lib/packs-header";

export default async function NewPackPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  if (!(await isAuthed())) redirect("/login");
  const { error } = await searchParams;
  return (
    <main className="min-h-screen pb-24">
      <PacksHeader authed back="/packs" />
      <div className={`${frame} pt-6 sm:pt-9`}>
        <PageHead title="Make a starter pack" />
        <div className={`${measure} pt-6`}>
          <PackEditor candidates={packCandidates()} error={error} />
        </div>
      </div>
    </main>
  );
}
