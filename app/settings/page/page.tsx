import Link from "next/link";
import { redirect } from "next/navigation";
import { Message } from "@/components/setting-parts";
import { SettingsShell } from "@/components/settings-shell";
import { buttonVariants } from "@/components/ui/button";
import { isAuthed } from "@/lib/auth";
import { YourPage } from "./your-page";

export const metadata = { title: "Edit your page" };

/** Settings > Edit your page: her name, pictures, bio and links. */
export default async function YourPageSettings({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  if (!(await isAuthed())) redirect("/login");
  const { saved, error } = await searchParams;
  return (
    <SettingsShell
      current="page"
      action={
        <Link href="/?pane=own" className={buttonVariants({ variant: "secondary", size: "sm" })}>
          See your page
        </Link>
      }
    >
      {saved === "1" && <Message>Saved. It&rsquo;s live here and on its way to your followers&rsquo; apps.</Message>}
      {error === "avatar" && <Message bad>The photo didn&rsquo;t come through. Pick it again.</Message>}
      {error === "header" && <Message bad>The header didn&rsquo;t come through. Pick it again.</Message>}
      <YourPage />
    </SettingsShell>
  );
}
