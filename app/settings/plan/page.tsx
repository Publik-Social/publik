import { redirect } from "next/navigation";
import { after } from "next/server";
import { Card, Section } from "@/components/setting-parts";
import { SettingsShell } from "@/components/settings-shell";
import { UsageMeter } from "@/components/usage-meter";
import { buttonVariants } from "@/components/ui/button";
import { isAuthed } from "@/lib/auth";
import { checkCommunity, communityOffer, hasCommunity } from "@/lib/community";
import { hostedBy } from "@/lib/email/config";
import { planLimits } from "@/lib/plan";
import { formatBytes, storageEnv, storageUsed } from "@/lib/storage";

export const metadata = { title: "Plan and storage" };

/** Settings > Plan and storage: what she pays for (hosted copies only) and how much her uploads take up. */
export default async function PlanPage() {
  if (!(await isAuthed())) redirect("/login");
  const host = hostedBy();
  // ask now on Personal, because they may come straight back from changing plan
  if (host && !hasCommunity()) await checkCommunity();
  else if (host) after(() => checkCommunity().then(() => undefined));
  const community = hasCommunity();
  const offer = communityOffer();
  const limits = planLimits();
  const storage = storageUsed();
  const limit = storageEnv.limit;
  return (
    <SettingsShell current="plan">
      {host && (
        <Section title="Your plan">
          <Card className="mt-4">
            <h3 className="font-serif text-[22px] leading-[26px] tracking-[-0.015em]">{community ? "Creator" : "Personal"}</h3>
            <p className="mt-1 text-sm text-ink-2">
              {community ? "Everything in Personal, support from readers, essays for supporters, and more room." : "Your page, podcast, essays by email and a group."}
            </p>
            {limits && (
              <p className="mt-1 text-sm text-ink-2">
                {limits.emails.toLocaleString("en-GB")} emails a month, {limits.storageGb} GB for uploads, and {limits.groups === 1 ? "one group" : `${limits.groups} groups`} of up to {limits.members.toLocaleString("en-GB")} members{limits.groups === 1 ? "" : " each"}.
              </p>
            )}
            {offer ? (
              <>
                <div className="mt-4 flex flex-wrap gap-2">
                  <a href={offer.url} rel="noreferrer" className={buttonVariants({ variant: "secondary" })}>
                    Manage your plan
                  </a>
                  {!community && (
                    <a href={offer.url} rel="noreferrer" className={buttonVariants({ variant: "secondary" })}>
                      See Creator{offer.price ? `, €${offer.price} a month` : ""}
                    </a>
                  )}
                </div>
                <p className="mt-2.5 text-xs text-muted-foreground">Opens your account page on {host}.</p>
              </>
            ) : (
              <p className="mt-3 text-xs text-muted-foreground">We couldn&rsquo;t reach {host} just now. Try again in a few minutes.</p>
            )}
          </Card>
        </Section>
      )}
      <Section title="Storage" id="storage">
        <div className="flex flex-col gap-3 pt-4">
          <UsageMeter
            label="Used by your uploads"
            used={storage.total}
            limit={limit}
            unit="used"
            format={formatBytes}
            warnAt={0.8}
            note={
              limit == null
                ? "Photos, videos and audio count. Your writing doesn’t."
                : storage.total >= limit
                  ? "You can still write, but new uploads won’t go through. Nothing is deleted."
                  : storage.total >= limit * 0.8
                    ? "Getting full. When it is, you can still write, but new uploads won’t go through. Nothing is deleted."
                    : "Photos, videos and audio count. Your writing doesn’t."
            }
            action={
              limit != null && storageEnv.moreUrl ? (
                <a href={storageEnv.moreUrl} className={buttonVariants({ variant: "secondary", size: "sm" })}>
                  Add more
                </a>
              ) : undefined
            }
          />
          {storage.total > 0 && (
            <dl className="px-1 text-xs">
              {[
                ["Photos", storage.photos] as const,
                ...(storage.originals > 0 ? [["Print-quality originals", storage.originals] as const] : []),
                ["Videos", storage.videos] as const,
                ...(storage.audio > 0 ? [["Podcast episodes", storage.audio] as const] : []),
              ].map(([label, bytes]) => (
                <div key={label} className="flex justify-between gap-4 py-1">
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd className="tabular-nums">{formatBytes(bytes)}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      </Section>
    </SettingsShell>
  );
}
