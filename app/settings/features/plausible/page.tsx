import { redirect } from "next/navigation";
import { disconnectPlausibleAction } from "@/app/actions";
import { Message, Row, Rows, Section } from "@/components/setting-parts";
import { SettingsShell } from "@/components/settings-shell";
import { Button, buttonVariants } from "@/components/ui/button";
import { isAuthed } from "@/lib/auth";
import { siteHost } from "@/lib/email/config";
import { dashboardUrl, PLAUSIBLE, plausibleAccount, plausibleOn } from "@/lib/plausible";
import { ConnectForm } from "./connect-form";

export const metadata = { title: "Visitor numbers" };
export const dynamic = "force-dynamic";

const text = "max-w-[52ch] pt-4 text-sm text-ink-2";
const out = "underline underline-offset-4";

/** Settings > Features > Visitor numbers: her own Plausible account. The numbers themselves are in Plausible. */
export default async function PlausiblePage({ searchParams }: { searchParams: Promise<{ test?: string }> }) {
  if (!(await isAuthed())) redirect("/login");
  const { test } = await searchParams;
  const account = plausibleAccount();
  const what = (
    <Section title="What Plausible gets to know">
      <p className={text}>
        Which of your public pages was opened, which site the visitor came from, and their browser and IP address. Plausible uses the IP address to
        tell visitors apart and guess the country, and says it doesn&rsquo;t keep it. There are no cookies.
      </p>
      <p className={text}>
        Not counted: you, when you&rsquo;re signed in, people whose browser asks not to be tracked, and anyone who reads you in their own app, by
        email or RSS. A line at the foot of your pages tells visitors that visits are counted.
      </p>
    </Section>
  );

  if (!account) {
    return (
      <SettingsShell current="features" heading="Visitor numbers" back="/settings/features">
        <p className="text-[15px] leading-relaxed text-ink-2">
          See how many people visit your page, what they read and where they came from, in your own account at{" "}
          <a href={PLAUSIBLE} target="_blank" rel="noreferrer" className={out}>
            Plausible
          </a>
          . It&rsquo;s a paid service from Estonia that counts visits without cookies.
        </p>
        <Section title="1. In Plausible">
          <p className={text}>
            Make an account and add <b className="font-medium text-foreground">{siteHost()}</b> as a site. When Plausible asks you to install a script,
            skip it: your Publik does that part.
          </p>
        </Section>
        <Section title="2. Here">
          <ConnectForm site={siteHost()} server="" label="Connect" />
        </Section>
        {what}
      </SettingsShell>
    );
  }

  return (
    <SettingsShell current="features" heading="Visitor numbers" back="/settings/features">
      {test === "counted" && <Message>Connected. We sent Plausible a test visit, and it arrived.</Message>}
      {test === "dropped" && (
        <Message bad>
          Saved, but Plausible didn&rsquo;t count our test visit. Check that {account.site} is added there, spelled the same. If you added it just now,
          wait a minute and save again below. Plausible also skips visits through some VPNs.
        </Message>
      )}
      <Rows>
        <Row title={`Connected to Plausible as ${account.site}`} help={plausibleOn() ? "Visits to your public pages are counted." : "Off. Turn it on under Features to count visits."}>
          <a href={dashboardUrl(account)} target="_blank" rel="noreferrer" className={buttonVariants({ size: "sm" })}>
            See your numbers
          </a>
        </Row>
        <Row title="Disconnect" help="Your Publik stops counting. The numbers you have stay in Plausible.">
          <form action={disconnectPlausibleAction}>
            <Button type="submit" variant="secondary" size="sm">
              Disconnect
            </Button>
          </form>
        </Row>
      </Rows>
      {what}
      <Section title="Change the site">
        <ConnectForm key={account.site + account.server} site={account.site} server={account.server === PLAUSIBLE ? "" : account.server} label="Save and test" />
      </Section>
    </SettingsShell>
  );
}
