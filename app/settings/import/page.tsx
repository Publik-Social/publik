import Link from "next/link";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { ChooseFile, ImportOptions, KeepLooking, UndoImport } from "@/components/import-steps";
import { Message, Row, Rows, Section, rowHelp, rowTitle } from "@/components/setting-parts";
import { SettingsShell } from "@/components/settings-shell";
import { buttonVariants } from "@/components/ui/button";
import { isAuthed } from "@/lib/auth";
import { emailConnected } from "@/lib/email/config";
import { getImport, importResult, needsSite, pastImports, runningImport, type ImportRow, type FacebookSummary, type InstagramSummary, type MastodonSummary, type Source, type EssaySummary, type XSummary } from "@/lib/importing/imports";
import { defaultPostLanguage, readLanguages } from "@/lib/languages";
import { thatFit } from "@/lib/importing/instagram";
import { formatBytes, roomLeft, storageEnv, storageUsed } from "@/lib/storage";
import { cancelImportAction, startImportAction } from "./actions";

export const metadata = { title: "Import" };
export const dynamic = "force-dynamic";

const n = (count: number, one: string, many = `${one}s`) => `${count.toLocaleString("en-GB")} ${count === 1 ? one : many}`;
const month = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
const day = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" });
const lead = "text-[15px] leading-relaxed text-ink-2";

/** Settings > Import: bring work from Substack, Ghost, WordPress, Mastodon, Instagram, X or Facebook. The steps and rules are in lib/importing/imports. */
export default async function ImportPage({ searchParams }: { searchParams: Promise<{ id?: string; error?: string }> }) {
  if (!(await isAuthed())) redirect("/login");
  const { id, error } = await searchParams;
  const current = (id ? getImport(id) : null) ?? runningImport();
  if (current?.state === "checked") return <Check row={current} badSite={error === "site"} />;
  if (current?.state === "running") return <Running row={current} />;
  if (current && current.state !== "undone") return <Done row={current} />;
  return <Start undone={current?.state === "undone"} />;
}

const NAMES: Record<Source, string> = { substack: "Substack", ghost: "Ghost", wordpress: "WordPress", mastodon: "Mastodon", instagram: "Instagram", x: "X", facebook: "Facebook" };
const isPosts = (source: Source) => source !== "substack" && source !== "ghost" && source !== "wordpress";
const thing = (source: Source) => (isPosts(source) ? "post" : "essay");

function Service({ from, what, steps, file, note }: { from: Source; what: string; steps: string[]; file: string; note: string }) {
  return (
    <details name="service" className="group">
      <summary className="flex min-h-[60px] cursor-pointer list-none items-center justify-between gap-6 py-3.5">
        <span>
          <span className={rowTitle}>{NAMES[from]}</span>
          <span className={rowHelp}>{what}</span>
        </span>
        <ChevronDown aria-hidden className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" strokeWidth={1.6} />
      </summary>
      <ol className="grid max-w-[480px] list-decimal gap-2 pl-5 text-sm text-ink-2 marker:text-muted-foreground">
        {steps.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
      <div className="pt-4 pb-5">
        <ChooseFile from={from} name={file} />
        <p className="mt-3 max-w-[440px] text-xs text-muted-foreground">{note}</p>
      </div>
    </details>
  );
}

function Start({ undone }: { undone: boolean }) {
  const past = pastImports();
  return (
    <SettingsShell current="import">
      {undone && <Message>The import is undone. What it added is gone from your Publik.</Message>}
      <p className={lead}>Bring what you&rsquo;ve shared on other platforms. Your old posts keep their dates, and nothing is sent to your followers.</p>
      <div className="divide-y border-y">
        <Service
          from="instagram"
          what="Posts and reels, with their words"
          file="Instagram export"
          note="Stories, comments and messages are left out."
          steps={[
            "In Instagram, open Settings, then Accounts Center, then Your information and permissions, then Export your information.",
            "Create an export to your device. Change three things: All time as the date range, JSON as the format, and Higher as the media quality.",
            "Instagram emails you when it’s ready. Pick the .zip here; if there are several, pick them all at once. If your Mac has opened one into a folder, right-click the folder and choose Compress first.",
          ]}
        />
        <Service
          from="facebook"
          what="Posts, pictures and clips, for only you to see at first"
          file="Facebook export"
          note="Facebook doesn’t say who could see each post, so they all go to your archive. You publish the ones you want. Messages, comments, groups and friends are never read."
          steps={[
            "In Facebook, open Settings and privacy, then Accounts Center, then Your information and permissions, then Export your information.",
            "Create an export to your device. Your posts are enough. Change three things: All time as the date range, JSON as the format, and Higher as the media quality.",
            "Facebook emails you when it’s ready. Pick the .zip here; if there are several, pick them all at once. If your Mac has opened one into a folder, right-click the folder and choose Compress first.",
          ]}
        />
        <Service
          from="x"
          what="Posts and threads, with their pictures and clips"
          file="X archive"
          note="Reposts, replies to other people and communities are left out. Direct messages and the rest of the file are never read."
          steps={[
            "On x.com, open More, then Settings and privacy, then Your account.",
            "Choose Download an archive of your data. X tells you when it’s ready, which can take a few days.",
            "Pick that .zip here. If your Mac has opened it into a folder, right-click the folder and choose Compress first.",
          ]}
        />
        <Service
          from="mastodon"
          what="Posts, pictures and clips"
          file="Mastodon archive"
          note="Direct messages, boosts, polls and replies to other people are left out."
          steps={["In Mastodon, open Preferences, then Import and export.", "Choose Request your archive. Mastodon emails you when the file is ready to download.", "Pick that file here. You don’t need to open it first."]}
        />
        <Service
          from="substack"
          what="Essays, drafts and their pictures"
          file="Substack export"
          note="Keep your Substack up until the import is done: the pictures are copied from there."
          steps={["In Substack, open your dashboard, then Settings, then Import / Export.", "Choose Create new export, and download the file when it’s ready.", "Pick that file here. You don’t need to open it first."]}
        />
        <Service
          from="ghost"
          what="Essays, drafts and their pictures"
          file="Ghost export"
          note="Keep your Ghost site up until the import is done: pictures that aren’t in the file are copied from there. Tags, comments and members are left out."
          steps={["In Ghost, open Settings, then Import/Export.", "Open the Export tab, choose All data, and download the export.", "Pick that file here. If your Mac has opened it into a folder, right-click the folder and choose Compress, then pick the .zip."]}
        />
        <Service
          from="wordpress"
          what="Posts as essays, drafts and their pictures"
          file="WordPress export"
          note="Keep your WordPress site up until the import is done: the pictures are copied from there. Your essays get the same look as everything else here. Pages, comments, categories and tags are left out."
          steps={["In WordPress, open Tools, then Export.", "Choose All content, and download the file.", "Pick that file here."]}
        />
      </div>
      <Section title="Your followers">
        <Rows>
          <Row title="Tell your people where you are" help="A note, a picture and a link to post on Instagram, Facebook or anywhere else">
            <Link href="/invite/post" className={buttonVariants({ variant: "secondary", size: "sm" })}>
              Open
            </Link>
          </Row>
          <Row title="Bring your followers from Mastodon" help="They can follow you here without doing anything themselves">
            <Link href="/settings/import/followers" className={buttonVariants({ variant: "secondary", size: "sm" })}>
              Open
            </Link>
          </Row>
        </Rows>
      </Section>
      {emailConnected() && (
        <Section title="Your email readers">
          <Row title="A list of subscribers" help="From Substack or Ghost, or a CSV file from any newsletter service">
            <Link href="/manage/email/import" className={buttonVariants({ variant: "secondary", size: "sm" })}>
              Import
            </Link>
          </Row>
        </Section>
      )}
      {past.length > 0 && (
        <Section title="Earlier imports">
          <Rows>
            {past.map((p) => (
              <Row key={p.id} title={NAMES[p.source]} help={p.finished_at ? day(p.finished_at) : undefined}>
                <Link href={`/settings/import?id=${p.id}`} className={buttonVariants({ variant: "secondary", size: "sm" })}>
                  Open
                </Link>
              </Row>
            ))}
          </Rows>
        </Section>
      )}
      <p className="text-xs text-muted-foreground">Moving from another Publik? Use the file from Download everything when you set up the new one.</p>
    </SettingsShell>
  );
}

function Count({ title, help, count }: { title: string; help: string; count: number }) {
  if (!count) return null;
  return (
    <Row title={title} help={help}>
      <span className="text-sm tabular-nums">{count.toLocaleString("en-GB")}</span>
    </Row>
  );
}

const joined = (parts: (string | 0 | undefined)[]) => new Intl.ListFormat("en-GB").format(parts.filter((part): part is string => !!part));

function EssayCounts({ s, room }: { s: EssaySummary; room: string }) {
  const leftOut = joined([s.podcasts && n(s.podcasts, "podcast episode"), s.threads && n(s.threads, "thread"), s.pages && n(s.pages, "page"), s.empty && n(s.empty, "empty post")]);
  return (
    <>
      <Count title="Published essays" help="Go on your page, with their original dates" count={s.published} />
      <Count title="Essays for free subscribers" help="Only your followers can read them" count={s.subscribers} />
      <Count title="Essays for paying readers" help="Saved as drafts, so they don’t become public" count={s.paying} />
      <Count title="Drafts" help="Saved as drafts" count={s.drafts} />
      <Count title="Pictures" help={`Copied to your Publik${room}`} count={s.pictures} />
      <Count title="Already here" help="From an earlier import. They won’t be added again" count={s.here} />
      {leftOut && <Row title="Left out" help={leftOut} />}
    </>
  );
}

function MastodonCounts({ s, room }: { s: MastodonSummary; room: string }) {
  const leftOut = joined([
    s.boosts && n(s.boosts, "boost"),
    s.replies && n(s.replies, "reply", "replies"),
    s.polls && n(s.polls, "poll"),
    s.messages && n(s.messages, "direct message"),
  ]);
  return (
    <>
      <Count title="Public posts" help="Go on your page, with their original dates" count={s.posts} />
      <Count title="Posts for followers" help="Only your followers can read them here too" count={s.followers} />
      <Count title="Pictures and clips" help={`They take up ${formatBytes(s.bytes)}${room}`} count={s.pictures} />
      <Count title="Pictures behind a warning" help="Left out, unless you choose otherwise below" count={s.hidden} />
      <Count title="Already here" help="From an earlier import. They won’t be added again" count={s.here} />
      {leftOut && <Row title="Left out" help={leftOut} />}
    </>
  );
}

function XCounts({ s, room }: { s: XSummary; room: string }) {
  const leftOut = joined([s.reposts && n(s.reposts, "repost"), s.replies && n(s.replies, "reply to others", "replies to others"), s.closed && `${n(s.closed, "post")} in communities or circles`]);
  return (
    <>
      <Count title="Posts" help="Go on your page, with their original dates" count={s.posts} />
      <Count title="Pictures and clips" help={`They take up ${formatBytes(s.bytes)}${room}`} count={s.pictures} />
      <Count title="Pictures marked as sensitive" help="Left out, unless you choose otherwise below" count={s.hidden} />
      <Count title="Already here" help="From an earlier import. They won’t be added again" count={s.here} />
      {leftOut && <Row title="Left out" help={leftOut} />}
    </>
  );
}

function FacebookCounts({ s, room, fit }: { s: FacebookSummary; room: string; fit: number }) {
  const leftOut = joined([
    s.shares && `${n(s.shares, "link or shared post", "links and shared posts")} without words of your own`,
    s.elsewhere && `${n(s.elsewhere, "post")} on other people’s timelines`,
    s.missing && `${n(s.missing, "post")} whose pictures aren’t in the file`,
  ]);
  return (
    <>
      <Count title="Posts" help={`${fit < s.sizes.length ? "The newest ones. " : ""}Only you can see them, until you publish them`} count={fit} />
      <Count title="Don’t fit" help="The oldest ones. They are left out, unless you make room first" count={s.sizes.length - fit} />
      <Count title="Pictures and clips" help={`They take up ${formatBytes(s.bytes)}${room}`} count={s.pictures} />
      <Count title="Already here" help="From an earlier import. They won’t be added again" count={s.here} />
      {leftOut && <Row title="Left out" help={leftOut} />}
    </>
  );
}

function InstagramCounts({ s, room, fit, archived }: { s: InstagramSummary; room: string; /** how many there's room for */ fit: number; /** of those, the archived ones */ archived: number }) {
  const all = s.sizes.filter((p) => p.archived).length;
  const leftOut = joined([
    s.missing && `${n(s.missing, "post")} whose pictures aren’t in the file`,
    s.stories && n(s.stories, "story", "stories"),
    s.archived && `${n(s.archived, "archived post")} (go back and tick “Include archived posts” to bring them)`,
  ]);
  return (
    <>
      <Count title="Posts and reels" help={fit - archived < s.sizes.length - all ? "The newest ones, with their original dates" : "Go on your page, with their original dates"} count={fit - archived} />
      <Count title="Archived posts" help={`${archived < all ? "The newest ones. " : ""}Only you can see them, until you publish them`} count={archived} />
      <Count title="Don’t fit" help="The oldest ones. They are left out, unless you make room first" count={s.sizes.length - fit} />
      <Count title="Pictures and clips" help={`They take up ${formatBytes(s.bytes)}${room}`} count={s.pictures} />
      <Count title="Already here" help="From an earlier import. They won’t be added again" count={s.here} />
      {leftOut && <Row title="Left out" help={leftOut} />}
    </>
  );
}

function Check({ row, badSite }: { row: ImportRow; badSite: boolean }) {
  const s = row.summary;
  const limit = storageEnv.limit;
  const left = limit == null ? null : Math.max(0, limit - storageUsed().total);
  const room = left == null ? "" : `. You have ${formatBytes(left)} left`;
  const months = s.first && s.last ? (month(s.first) === month(s.last) ? ` from ${month(s.first)}` : ` from ${month(s.first)} to ${month(s.last)}`) : "";
  const one = thing(row.source);
  // counted now, not when the file was read: she may have made room since
  const fits = row.source === "instagram" || row.source === "facebook" ? thatFit(row.summary.sizes, roomLeft()) : null;
  const fit = fits ? fits.length : row.total;
  const archived = fits?.filter((p) => p.archived).length ?? 0;
  return (
    <SettingsShell current="import" heading="Check your import" back="/settings/import">
      <p className={lead}>
        {row.total ? `We found ${n(row.total, s.here ? `new ${one}` : one)}${months}. Nothing has been added yet.` : !s.here ? "There is nothing to import in this file." : "Everything in this file is already in your Publik."}
      </p>
      {badSite && <Message bad>{row.source === "ghost" && !needsSite(row.summary) ? "That doesn’t look like a web address. Check it, or leave it empty." : "Nothing answers at that address. Check it, and that your Ghost site is up."}</Message>}
      {(row.source === "mastodon" || row.source === "x") && left != null && row.summary.bytes > left && (
        <Message bad>There isn&rsquo;t room for all the pictures. The posts come anyway, but the last pictures will be missing. Make room under Storage first if you want them all.</Message>
      )}
      {(row.source === "instagram" || row.source === "facebook") && row.summary.missing > 0 && (
        <Message bad>
          The pictures of {n(row.summary.missing, "post")} aren&rsquo;t here. If {NAMES[row.source]} gave you several files, go back and pick them all at once.
        </Message>
      )}
      {fit < row.total && (
        <Message bad>
          {fit > 0 ? `There’s room for the newest ${n(fit, "post")} of ${row.total.toLocaleString("en-GB")}.` : "There isn’t room for these posts."} To bring them all, make room under{" "}
          <Link href="/settings/plan" className="underline underline-offset-4">
            Storage
          </Link>{" "}
          first, then come back here. The file waits for a day.
        </Message>
      )}
      <div className="divide-y border-y">{row.source === "instagram" ? <InstagramCounts s={row.summary} room={room} fit={fit} archived={archived} /> : row.source === "facebook" ? <FacebookCounts s={row.summary} room={room} fit={fit} /> : row.source === "x" ? <XCounts s={row.summary} room={room} /> : row.source === "mastodon" ? <MastodonCounts s={row.summary} room={room} /> : <EssayCounts s={row.summary} room={room} />}</div>
      {fit > 0 ? (
        <ImportOptions
          start={startImportAction.bind(null, row.id)}
          cancel={cancelImportAction.bind(null, row.id)}
          label={row.source === "mastodon" || row.source === "x" ? "Import posts" : row.source === "instagram" || row.source === "facebook" ? `Import ${n(fit, one)}` : `Import ${n(row.total, one)}`}
          askAudience={fits ? fit > archived : row.source === "x" ? true : row.source === "mastodon" ? row.summary.posts + row.summary.hidden > 0 : (row.summary as EssaySummary).published > 0}
          audience={row.source === "x" ? null : row.source !== "instagram" ? "public" : row.summary.closed == null ? null : row.summary.closed ? "private" : "public"}
          was={NAMES[row.source]}
          things={`${one}s`}
          hidden={row.source === "mastodon" || row.source === "x" ? row.summary.hidden : 0}
          host={isPosts(row.source) || row.source === "wordpress" ? null : (row.summary as EssaySummary).host}
          site={row.source !== "ghost" ? undefined : needsSite(row.summary) ? "needed" : "helps"}
          language={defaultPostLanguage()}
          mine={readLanguages()}
        />
      ) : (
        <form action={cancelImportAction.bind(null, row.id)}>
          <button className={buttonVariants({ variant: "secondary" })}>Back</button>
        </form>
      )}
      {fit > 0 && (
        <p className="text-xs text-muted-foreground">Your followers won&rsquo;t get anything in their feeds, and nothing is emailed. You can undo the whole import afterwards.</p>
      )}
    </SettingsShell>
  );
}

function Running({ row }: { row: ImportRow }) {
  const share = row.total ? Math.round((row.done / row.total) * 100) : 0;
  return (
    <SettingsShell current="import" heading="Importing" back="/settings">
      <KeepLooking />
      <p className={lead}>Your {thing(row.source)}s and their pictures are on their way. You can close this page, it goes on without you.</p>
      <div>
        <p className="flex justify-between text-sm" role="status">
          <span>{isPosts(row.source) ? "Posts" : "Essays"}</span>
          <span className="tabular-nums">
            {row.done.toLocaleString("en-GB")} of {row.total.toLocaleString("en-GB")}
          </span>
        </p>
        <div role="progressbar" aria-label="Imported so far" aria-valuemin={0} aria-valuemax={100} aria-valuenow={share} className="mt-2.5 h-2 overflow-hidden rounded-full bg-muted">
          <div className="h-full rounded-full bg-highlight transition-[width]" style={{ width: `${share}%` }} />
        </div>
      </div>
    </SettingsShell>
  );
}

function Gap({ children, href }: { children: ReactNode; href: string }) {
  return (
    <li>
      <Link href={href} className="underline underline-offset-4">
        {children}
      </Link>
    </li>
  );
}

function Done({ row }: { row: ImportRow }) {
  const result = importResult(row.id);
  const missed = result.gaps.reduce((sum, g) => sum + g.missed, 0);
  const lost = result.gaps.reduce((sum, g) => sum + g.lost, 0);
  const where = [
    result.published && `${n(result.published, thing(row.source))} ${result.published === 1 ? "is" : "are"} on your page`,
    result.drafts && `${result.published ? result.drafts.toLocaleString("en-GB") : n(result.drafts, thing(row.source))} ${result.drafts === 1 ? "is" : "are"} in your ${isPosts(row.source) ? "archive" : "drafts"}`,
  ].filter(Boolean);
  const kept = isPosts(row.source) ? { href: "/manage/archive", label: "See your archive" } : { href: "/manage/essays", label: "See your drafts" };
  const failed = row.state === "failed";
  return (
    <SettingsShell current="import" heading={failed ? "The import stopped" : `Your ${thing(row.source)}s are here`} back="/settings/import">
      {failed && <Message bad>Something went wrong before everything arrived. Import the same file again to add the rest: what&rsquo;s here already won&rsquo;t come twice.</Message>}
      {isPosts(row.source) && row.skipped.length > 0 && (
        <Message bad>
          {n(row.skipped.length, "post")} from {joined([...new Set(row.skipped.map(month))])} couldn&rsquo;t be added: {row.skipped.length === 1 ? "its pictures" : "their pictures"} can&rsquo;t be used here.
        </Message>
      )}
      {!isPosts(row.source) && row.skipped.length > 0 && (
        <Message bad>
          {n(row.skipped.length, "essay")} {row.skipped.length === 1 ? "was" : "were"} too long to add: {row.skipped.join(", ")}.
        </Message>
      )}
      <p className={lead}>{where.length ? `${where.join(" and ")}.` : "Nothing from this import is here any more."}</p>
      {(missed > 0 || lost > 0) && (
        <details className="rounded-lg bg-muted px-3.5 py-3 text-sm">
          <summary className="cursor-pointer">
            {[missed && `${n(missed, "picture")} couldn’t be fetched`, lost && `${n(lost, row.source !== "substack" ? "sound, clip, file or part for some readers" : "sound, poll or file", row.source !== "substack" ? "sounds, clips, files or parts for some readers" : "sounds, polls or files")} ${lost === 1 ? "was" : "were"} left out`].filter(Boolean).join(", and ")}. <span className="underline underline-offset-4">See which {thing(row.source)}s</span>
          </summary>
          <ul className="mt-3 grid gap-2">
            {result.gaps.map((g) => (
              <Gap key={g.id} href={g.href}>
                {g.title}
              </Gap>
            ))}
          </ul>
        </details>
      )}
      {where.length > 0 && (
        <div className="flex flex-wrap items-start gap-2">
          <Link href={!result.published ? kept.href : isPosts(row.source) ? "/" : "/?kind=article"} className={buttonVariants()}>
            {result.published ? "See your page" : kept.label}
          </Link>
          {result.published > 0 && result.drafts > 0 && (
            <Link href={kept.href} className={buttonVariants({ variant: "secondary" })}>
              {kept.label}
            </Link>
          )}
          <UndoImport id={row.id} />
        </div>
      )}
    </SettingsShell>
  );
}
