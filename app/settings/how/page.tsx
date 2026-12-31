import Link from "next/link";
import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { domainOf } from "@/components/app-header";
import { CopyLink } from "@/components/copy-link";
import { FullUsernameParts } from "@/components/full-username";
import { Card, Section } from "@/components/setting-parts";
import { SettingsShell } from "@/components/settings-shell";
import { isAuthed } from "@/lib/auth";
import { config } from "@/lib/config";
import { emailOn } from "@/lib/email/config";
import { isLocked } from "@/lib/follow-requests";

export const metadata = { title: "How Publik works" };

const link = "font-medium text-highlight hover:underline";

/**
 * Settings > How Publik works: what a newcomer wonders about, in one place
 * that stays. The setup screen is gone once it's filled in.
 */
export default async function HowPage() {
  if (!(await isAuthed())) redirect("/login");
  const domain = domainOf(config.displayHandle);
  return (
    <SettingsShell current="how">
      <Section title="Your link and your username">
        <div className="flex flex-col gap-3 pt-4">
          <Address label="Your page, the link you share with anyone" value={domain} copy={config.origin} />
          <Address label="Your full username, for people who follow you from their own Publik or another app" value={config.displayHandle} copy={config.displayHandle} />
          <Text>
            <FullUsernameParts username={config.handle} domain={domain} />
          </Text>
        </div>
      </Section>

      <Section title="Do I need Mastodon?">
        <Text>
          No. Your Publik is all you need to post, to follow people and to be followed.
        </Text>
        <Text>
          Mastodon is another app. Publik and Mastodon can talk to each other, a bit like Gmail and Outlook can. So someone on Mastodon can follow you
          from there, and you can follow them from here, without either of you joining the other&rsquo;s app. All the apps that can do this are
          together called the fediverse. You don&rsquo;t have to know that word to use Publik.
        </Text>
      </Section>

      <Section title="How do people follow me?">
        <Text>
          Send them your link. If they have a Publik or use an app like Mastodon, they press Follow on your page and type their own full username.
          {emailOn() && " If they don’t, they can leave their email there and get your essays that way."}
          {isLocked() && " You say yes to new followers in Activity."}
        </Text>
        <Text>Anyone with the link can read what you post for everyone. No account is needed for that.</Text>
      </Section>

      <Section title="How do I follow someone?">
        <Text>
          Open <Link href="/people" className={link}>People</Link> in the menu, and paste their full username, or a link to their page. Their new posts then show up in your feed.
        </Text>
      </Section>
    </SettingsShell>
  );
}

function Text({ children }: { children: ReactNode }) {
  return <p className="max-w-[520px] pt-3 text-[15px] leading-relaxed text-ink-2">{children}</p>;
}

function Address({ label, value, copy }: { label: string; value: string; copy: string }) {
  return (
    <Card className="flex items-center gap-3 py-3">
      <span className="min-w-0 flex-1">
        <span className="block text-xs text-muted-foreground">{label}</span>
        <span className="mt-0.5 block font-mono text-[13px] break-all select-all">{value}</span>
      </span>
      <CopyLink link={copy} label="Copy" variant="secondary" />
    </Card>
  );
}
