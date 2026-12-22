import { notFound, redirect } from "next/navigation";
import { PageHead, frame } from "@/components/page-frame";
import { PackView } from "@/components/pack-view";
import { isAuthed } from "@/lib/auth";
import { PacksHeader } from "@/lib/packs-header";
import { followStates, getStarterPack } from "@/lib/starter-packs";

/** One of the picks that ship with Publik. Signed in only: it's for finding people to follow. */
export default async function PickPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ followed?: string; failed?: string; error?: string }>;
}) {
  if (!(await isAuthed())) redirect("/login");
  const { slug } = await params;
  const pack = await getStarterPack(slug);
  if (!pack) notFound();
  return (
    <main className="min-h-screen pb-24">
      <PacksHeader authed back="/packs" detail={pack.title} />
      <div className={`${frame} pt-6 sm:pt-9`}>
        <PageHead title={pack.title} aside={`${pack.people.length} people`} />
        <PackView
          pack={pack}
          states={followStates()}
          back={`/packs/picks/${slug}`}
          hidden={{ source: "pick", slug }}
          authed
          notice={await searchParams}
        />
      </div>
    </main>
  );
}
