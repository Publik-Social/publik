import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft, Settings } from "lucide-react";
import { AppHeader, domainOf } from "@/components/app-header";
import { Archive, formatTabs } from "@/components/archive";
import { FilterTabs } from "@/components/filter-tabs";
import { ProfileHeader } from "@/components/profile-header";
import { isAuthed } from "@/lib/auth";
import { config } from "@/lib/config";
import { myProfileHeader } from "@/lib/my-profile";
import { listPostsPaged, countsByKind, firstPostAt } from "@/lib/posts";
import { getProfile } from "@/lib/profile";
import { requestClock } from "@/lib/relative";
import { unreadCount } from "@/lib/social";
import { listReposts } from "@/lib/reposts";
import { unreadActivityCounts } from "@/lib/activity";

/**
 * Her full profile, laid out exactly like anyone else's (/people/…) and like
 * her public page: what the world sees, plus "Edit profile". Visitors get
 * the public home, which is the same thing.
 */
export default async function MyProfilePage({ searchParams }: { searchParams: Promise<{ kind?: string }> }) {
  if (!(await isAuthed())) redirect("/");
  const { kind } = await searchParams;
  const active = kind && kind !== "all" ? kind : "all";
  const now = requestClock();
  const profile = getProfile();
  const { posts, hasMore } = listPostsPaged(kind);
  const counts = countsByKind();

  return (
    <main className="lg:flex lg:h-screen lg:flex-col lg:overflow-hidden">
      <AppHeader handle={config.displayHandle} me={getProfile()} unread={unreadCount()} activity={unreadActivityCounts().total} authed />
      <div className="pane-scroll lg:min-h-0 lg:flex-1 lg:overflow-y-auto">
        <div className="mx-auto flex w-full max-w-[600px] flex-col gap-4 px-3 py-5 sm:px-5">
          <div className="flex items-center gap-2">
            <Link
              href="/"
              aria-label="Back home"
              className="flex size-9 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <ArrowLeft className="size-5" />
            </Link>
            <h1 className="font-display text-[30px] leading-none tracking-[-0.022em]">Profile</h1>
            <span className="ml-auto text-[13px] text-muted-foreground">As others see it</span>
          </div>
          <ProfileHeader
            {...myProfileHeader()}
            action={
              <Link
                href="/settings"
                aria-label="Settings"
                title="Settings"
                className="flex size-[38px] items-center justify-center rounded-lg text-ink-2 transition-colors hover:bg-muted hover:text-foreground"
              >
                <Settings className="size-[19px]" strokeWidth={1.4} />
              </Link>
            }
          />
          <FilterTabs items={formatTabs(active, "/profile", counts)} />
          <section aria-label="Published posts" className="flex flex-col gap-3">
            <Archive
              reposts={listReposts()}
              since={firstPostAt()}
              domain={domainOf(config.displayHandle)}
              total={counts[active] ?? posts.length}
              posts={posts}
              active={active}
              now={now}
              hasMore={hasMore}
              avatarName={profile.name}
              avatarSrc={profile.avatarUrl}
              empty="Nothing published yet."
            />
          </section>
        </div>
      </div>
    </main>
  );
}
