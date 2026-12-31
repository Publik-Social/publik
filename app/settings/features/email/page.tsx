import { redirect } from "next/navigation";
import { disconnectEmailAction } from "@/app/actions";
import { CopyLink } from "@/components/copy-link";
import { Row, Section } from "@/components/setting-parts";
import { SettingsShell } from "@/components/settings-shell";
import { Button } from "@/components/ui/button";
import { isAuthed } from "@/lib/auth";
import { emailConnected, emailEnv, emailOnServer, replyTo, siteHost, siteOrigin } from "@/lib/email/config";
import { ConnectForm, SecretForm } from "./connect-form";

export const metadata = { title: "Set up essays by email" };
export const dynamic = "force-dynamic";

const lead = "text-[15px] leading-relaxed text-ink-2";
const steps = "grid max-w-[52ch] list-decimal gap-2 pl-5 text-sm text-ink-2 marker:text-muted-foreground";
const out = "underline underline-offset-4";

/** Settings > Features > Essays by email: her own Lettermint account, on a Publik she runs herself. */
export default async function SetUpEmailPage() {
  if (!(await isAuthed())) redirect("/login");
  // set up on the server, or by whoever hosts it
  if (emailOnServer()) redirect("/manage/email");
  const connected = emailConnected();
  const webhook = `${siteOrigin()}/api/email/webhook`;
  const bare = siteHost().replace(/^www\./, "").replace(/:\d+$/, "");

  if (!connected) {
    return (
      <SettingsShell current="features" heading="Set up essays by email" back="/settings/features">
        <p className={lead}>
          Your essays are sent through your own account at{" "}
          <a href="https://lettermint.co" target="_blank" rel="noreferrer" className={out}>
            Lettermint
          </a>
          , a Dutch email service. The list of readers stays here with you.
        </p>
        <Section title="1. In Lettermint">
          <ol className={`${steps} pt-4`}>
            <li>Make an account and add a domain to send from, such as letters.{bare}. Lettermint shows a few DNS records.</li>
            <li>Add those records where you bought your domain. It can take an hour before Lettermint sees them.</li>
            <li>Open Projects and make one for both transactional and broadcast email. Under API tokens, create a token and copy it.</li>
          </ol>
        </Section>
        <Section title="2. Here">
          <ConnectForm from="" to={replyTo() ?? ""} example={`hello@letters.${bare}`} label="Connect and send me a test" />
        </Section>
      </SettingsShell>
    );
  }

  const reports = Boolean(emailEnv.webhookSecret);
  return (
    <SettingsShell current="features" heading="Email service" back="/settings/features">
      <Row title="Connected to Lettermint" help={`Your essays are sent from ${emailEnv.from}. We sent you a test email when you connected.`}>
        <form action={disconnectEmailAction}>
          <Button type="submit" variant="secondary" size="sm">
            Disconnect
          </Button>
        </form>
      </Row>
      <Section title="Addresses that stop working">
        <p className="max-w-[52ch] pt-4 text-sm text-ink-2">
          {reports
            ? "Lettermint tells your Publik when an address stops working or someone marks an essay as spam, and they come off your list."
            : "One more step: let Lettermint tell your Publik when an address stops working or someone marks an essay as spam, so they come off your list. Lettermint can close accounts that keep writing to them."}
        </p>
        <details open={!reports} className="pt-4">
          <summary className="cursor-pointer text-sm font-medium">{reports ? "Change the webhook" : "How to do it"}</summary>
          <ol className={`${steps} pt-3`}>
            <li>In Lettermint, open Webhooks and create one for your project.</li>
            <li>
              As endpoint URL, paste <span className="font-mono text-[13px] break-all">{webhook}</span>{" "}
              <span className="ml-1 inline-block align-middle">
                <CopyLink link={webhook} label="Copy" variant="secondary" />
              </span>
            </li>
            <li>Under Events, turn on hard bounced, spam complaint and unsubscribed, and save.</li>
            <li>Copy the signing secret from the same page and paste it here.</li>
          </ol>
          <SecretForm />
        </details>
      </Section>
      <Section title="Change the token or address">
        <ConnectForm from={emailEnv.from ?? ""} to={replyTo() ?? ""} example={`hello@letters.${bare}`} label="Save and send me a test" />
      </Section>
    </SettingsShell>
  );
}
