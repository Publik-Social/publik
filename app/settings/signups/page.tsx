import { notFound, redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { AppHeader } from "@/components/app-header";
import { PageHead, frame } from "@/components/page-frame";
import { config } from "@/lib/config";
import { isAuthed } from "@/lib/auth";
import { getProfile } from "@/lib/profile";
import { site } from "@/lib/site";
import { all, byAddress, update, log } from "@/lib/signup/store";
import { markReady } from "@/lib/signup/billing";

/** publik.social only: who signed up for hosting, and the two hand steps (ready, deleted). */
async function readyAction(form: FormData) {
  "use server";
  if (!site.enabled || !(await isAuthed())) redirect("/login");
  const s = byAddress(String(form.get("address")));
  const code = String(form.get("code") ?? "").trim();
  if (s && s.status === "waiting" && code) await markReady(s, code);
  revalidatePath("/settings/signups");
}

async function deletedAction(form: FormData) {
  "use server";
  if (!site.enabled || !(await isAuthed())) redirect("/login");
  const s = byAddress(String(form.get("address")));
  if (s && s.status === "paused") {
    update(s.id, { status: "deleted" });
    log(s.id, "deleted");
  }
  revalidatePath("/settings/signups");
}

const day = (iso: string | null) => (iso ? iso.slice(0, 10) : "");

export default async function SignupsPage() {
  if (!site.enabled) notFound();
  if (!(await isAuthed())) redirect("/login");
  const rows = all("SELECT * FROM signups ORDER BY id DESC");
  return (
    <main className="min-h-screen pb-24">
      <AppHeader handle={config.displayHandle} me={getProfile()} authed back="/settings" />
      <div className={`${frame} pt-6 sm:pt-9`}>
        <PageHead title="Signups" />
        {rows.length === 0 ? (
          <p className="pt-8 text-muted-foreground">Nobody has signed up yet.</p>
        ) : (
          <ul className="mt-7 border-t">
            {rows.map((s) => (
              <li key={s.id} className="grid gap-3 border-b py-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
                <div className="min-w-0">
                  <p className="truncate text-[15px] font-medium">@{s.username}@{s.address}.{site.hostedDomain}</p>
                  <p className="truncate text-[13.5px] text-muted-foreground">
                    {s.email} · <span className="font-mono text-[11px] tracking-[0.06em] text-highlight uppercase">{s.status}</span>
                    {" · "}signed up {day(s.created_at)}
                    {s.trial_ends_at && s.status === "trial" && ` · trial until ${day(s.trial_ends_at)}`}
                    {s.paid_until && ` · paid until ${day(s.paid_until)}`}
                  </p>
                </div>
                {s.status === "waiting" && (
                  <form action={readyAction} className="flex gap-2">
                    <input type="hidden" name="address" value={s.address} />
                    <input name="code" required placeholder="Setup code" aria-label={`Setup code for ${s.address}`}
                      className="h-[38px] w-36 rounded-lg border bg-background px-3 text-[14px]" />
                    <button className="h-[38px] rounded-lg bg-primary px-3.5 text-[14px] font-medium text-primary-foreground">Mark ready</button>
                  </form>
                )}
                {s.status === "paused" && (
                  <form action={deletedAction}>
                    <input type="hidden" name="address" value={s.address} />
                    <button className="h-[38px] rounded-lg border px-3.5 text-[14px] font-medium">Mark deleted</button>
                  </form>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </main>
  );
}
