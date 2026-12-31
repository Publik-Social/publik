import { notFound, redirect } from "next/navigation";
import { ManageShell } from "@/components/manage-shell";
import { isAuthed } from "@/lib/auth";
import { essaysToChoose, seriesBySlug, seriesForm, startHereId } from "@/lib/series";
import { START_NAME, type SeriesForm as Form } from "@/lib/series-shape";
import { SeriesForm } from "./series-form";

export const metadata = { title: "Series" };

/** Manage > Essays > a series: /new, /start for Start here, or one there is. */
export default async function SeriesFormPage({ params }: { params: Promise<{ id: string }> }) {
  if (!(await isAuthed())) redirect("/login");
  const { id } = await params;
  const start = startHereId();
  if (id === "start" && start) redirect(`/manage/essays/series/${start}`);
  const fresh: Form | null = id === "new" ? { name: "", line: "", kind: "series", essays: [] } : id === "start" ? { name: START_NAME, line: "", kind: "start", essays: [] } : null;
  const known = fresh ? null : seriesForm(id);
  const form = fresh ?? known;
  if (!form) notFound();
  const { name, line, kind, essays } = form;
  const open = known && seriesBySlug(known.slug)!.essays.length > 0 ? `/series/${known.slug}` : null;
  return (
    <ManageShell current="essays" heading={kind === "start" ? START_NAME : known ? name : "New series"} back="/manage/essays">
      <SeriesForm key={id} id={fresh ? null : id} saved={{ name, line, kind, essays }} choices={essaysToChoose()} open={open} />
    </ManageShell>
  );
}
