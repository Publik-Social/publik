import { redirect } from "next/navigation";
import { SettingsShell } from "@/components/settings-shell";
import { isAuthed } from "@/lib/auth";
import { YourPage } from "./page/your-page";

export const metadata = { title: "Settings" };

/** Settings: the list on a phone, the first page beside it on a computer. */
export default async function SettingsPage() {
  if (!(await isAuthed())) redirect("/login");
  return (
    <SettingsShell current="page" index>
      <YourPage />
    </SettingsShell>
  );
}
