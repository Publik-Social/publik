import { redirect } from "next/navigation";
import { PublicPage } from "@/components/public-page";
import { isAuthed } from "@/lib/auth";

/** Her page exactly as visitors get it, with a line at the top that says so. Visitors have the real one at /. */
export default async function MyProfilePage({ searchParams }: { searchParams: Promise<{ kind?: string }> }) {
  if (!(await isAuthed())) redirect("/");
  return <PublicPage kind={(await searchParams).kind} preview />;
}
