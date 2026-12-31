import { redirect } from "next/navigation";
import { PageHead, frame, measure } from "@/components/page-frame";
import { PackView } from "@/components/pack-view";
import { isAuthed } from "@/lib/auth";
import { PacksHeader } from "@/lib/packs-header";
import { fetchRemotePack, followStates } from "@/lib/starter-packs";

/** Someone else's pack, opened from its link, to follow everyone in it from here. */
export default async function OpenPackPage({
  searchParams,
}: {
  searchParams: Promise<{ link?: string; followed?: string; failed?: string; error?: string }>;
}) {
  if (!(await isAuthed())) redirect("/login");
  const notice = await searchParams;
  const link = notice.link ?? "";
  const pack = await fetchRemotePack(link);
  if (!pack) redirect("/packs?error=pack");
  const by = pack.owner.name ?? pack.owner.handle;
  return (
    <main className="min-h-screen pb-24">
      <PacksHeader authed back="/packs" />
      <div className={`${frame} pt-6 sm:pt-9`}>
        <PageHead title={pack.title} aside={`${pack.people.length} people`} />
        {by && (
          <p className={`${measure} pt-4 text-[14px] text-muted-foreground`}>
            A starter pack by <span className="text-foreground">{by}</span>
            {pack.owner.name && pack.owner.handle && ` ${pack.owner.handle}`} ·{" "}
            <a href={pack.page} rel="noopener" className="hover:underline">
              see it on their site
            </a>
          </p>
        )}
        <PackView
          pack={pack}
          states={followStates()}
          back={`/packs/open?link=${encodeURIComponent(link)}`}
          hidden={{ source: "link", link }}
          authed
          notice={notice}
        />
      </div>
    </main>
  );
}
