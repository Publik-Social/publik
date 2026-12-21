import { notFound, redirect } from "next/navigation";
import { PageHead, frame, measure } from "@/components/page-frame";
import { PackEditor } from "@/components/pack-editor";
import { isAuthed } from "@/lib/auth";
import { packCandidates } from "@/lib/pack-candidates";
import { PacksHeader } from "@/lib/packs-header";
import { getMyPack } from "@/lib/starter-packs";

export default async function EditPackPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  if (!(await isAuthed())) redirect("/login");
  const pack = getMyPack((await params).slug);
  if (!pack) notFound();
  const { error } = await searchParams;
  return (
    <main className="min-h-screen pb-24">
      <PacksHeader authed back={`/packs/${pack.slug}`} />
      <div className={`${frame} pt-6 sm:pt-9`}>
        <PageHead title="Edit starter pack" />
        <div className={`${measure} pt-6`}>
          <PackEditor pack={pack} candidates={packCandidates(pack)} error={error} />
        </div>
      </div>
    </main>
  );
}
