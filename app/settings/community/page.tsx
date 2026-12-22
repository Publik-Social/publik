import { notFound, redirect } from "next/navigation";
import { SettingsShell } from "@/components/settings-shell";
import { buttonVariants } from "@/components/ui/button";
import { isAuthed } from "@/lib/auth";
import { checkCommunity, communityOffer, hasCommunity } from "@/lib/community";
import { emailConnected, hostedBy } from "@/lib/email/config";

export const metadata = { title: "Community" };
export const dynamic = "force-dynamic";

const parts = () => [
  ["Groups", "Start a group at its own address. People join for free from Publik, Mastodon or any fediverse app."],
  ["Support from readers", `Let readers pay you every month, straight to your own Mollie account. We take no share.${emailConnected() ? "" : " It needs email, which your Publik can’t send yet."}`],
];

/** Settings > Community, on hosted copies: what the add-on is, and the way to add or remove it. */
export default async function CommunityPage() {
  if (!(await isAuthed())) redirect("/login");
  if (!hostedBy()) notFound();
  // fresh, because they often come straight back from adding it
  await checkCommunity();
  const on = hasCommunity();
  const offer = communityOffer();
  return (
    <SettingsShell current="community">
      <section aria-label="Community" className="rounded-2xl border bg-card px-5 py-5">
        <h2 className="font-serif text-[26px] leading-[1.15] tracking-[-0.015em]">{on ? "You have Community." : "Gather people around what you write."}</h2>
        <p className="mt-1.5 text-sm text-ink-2">
          {on ? "It’s part of your plan. This is what it gives you:" : `Community is an add-on to your plan${offer ? `, for €${offer.price} a month` : ""}.`}
        </p>
        <dl className="mt-4 border-t">
          {parts().map(([name, text]) => (
            <div key={name} className="border-b py-3">
              <dt className="text-sm font-medium">{name}</dt>
              <dd className="mt-0.5 text-sm text-ink-2">{text}</dd>
            </div>
          ))}
        </dl>
        {offer ? (
          <>
            <a href={offer.url} rel="noreferrer" className={buttonVariants({ variant: on ? "secondary" : "default", className: "mt-5" })}>
              {on ? "Manage your plan" : "Add Community"}
            </a>
            <p className="mt-2.5 text-xs text-muted-foreground">
              {on ? `Opens your account page on ${hostedBy()}.` : `Opens your account page on ${hostedBy()}, where you see what you’ll pay before you add it.`}
            </p>
          </>
        ) : (
          <p className="mt-5 text-sm text-muted-foreground">We couldn&rsquo;t reach {hostedBy()} just now. Try again in a few minutes.</p>
        )}
      </section>
    </SettingsShell>
  );
}
