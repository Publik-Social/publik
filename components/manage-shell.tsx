import Link from "next/link";
import type { ReactNode } from "react";
import { Archive, CalendarDays, FileText, Files, HeartHandshake, Mail, Mic, Users } from "lucide-react";
import { SideShell, type SideItem } from "@/components/side-shell";
import { countArchived } from "@/lib/archive";
import { countPublished } from "@/lib/audience";
import { countArticleDrafts } from "@/lib/articles";
import { managed, type Managed } from "@/lib/features";
import { listSchedules } from "@/lib/schedule";

const PAGES: Record<Managed, Pick<SideItem, "href" | "label" | "icon">> = {
  // not "Essays by email", its name in Settings: next to Essays that reads as the same thing twice
  email: { href: "/manage/email", label: "Email list", icon: Mail },
  podcast: { href: "/manage/podcast", label: "Podcast", icon: Mic },
  events: { href: "/manage/events", label: "Events", icon: CalendarDays },
  groups: { href: "/manage/groups", label: "Groups", icon: Users },
  support: { href: "/manage/support", label: "Support", icon: HeartHandshake },
};

function essays(): SideItem {
  const planned = listSchedules().size;
  const drafts = countArticleDrafts() - planned;
  const line = [drafts > 0 && `${drafts} ${drafts === 1 ? "draft" : "drafts"}`, planned > 0 && `${planned} planned`].filter(Boolean).join(", ");
  return { key: "essays", href: "/manage/essays", label: "Essays", line: line || "Drafts and planned essays", icon: FileText };
}

function posts(): SideItem {
  const { public: open, private: closed } = countPublished();
  const n = open + closed;
  return { key: "posts", href: "/manage/posts", label: "Posts", line: n ? `${n.toLocaleString("en-GB")} on your page, and who can see them` : "Who can see your posts", icon: Files };
}

/** listed while there is something in it */
function archive(current: string): SideItem[] {
  const n = countArchived();
  return n || current === "archive" ? [{ key: "archive", href: "/manage/archive", label: "Archive", line: n ? `${n.toLocaleString("en-GB")} ${n === 1 ? "post" : "posts"} only you can see` : "Posts only you can see", icon: Archive }] : [];
}

/** the email list belongs with the essays it sends, so it comes right after them */
const ORDER = ["essays", ...Object.keys(PAGES), "posts", "archive"];

/** Manage: where she runs what she has turned on. A feature is listed once there is something to run. */
export function ManageShell(props: { current: "essays" | "posts" | "archive" | Managed; index?: boolean; heading?: string; back?: string; action?: ReactNode; children: ReactNode }) {
  const items: SideItem[] = [essays(), ...managed().map(({ key, line, count }) => ({ key, line, count, ...PAGES[key] })), posts(), ...archive(props.current)];
  // the page being set up is in the list too, before it counts as running
  if (!items.some((i) => i.key === props.current)) items.push({ key: props.current, line: "Not finished", ...PAGES[props.current as Managed] });
  items.sort((a, b) => ORDER.indexOf(a.key) - ORDER.indexOf(b.key));
  return (
    <SideShell
      title="Manage"
      home="/manage"
      items={items}
      footer={
        <Link href="/settings/features" className="text-[14px] font-medium text-highlight hover:underline">
          Turn on more features
        </Link>
      }
      {...props}
    />
  );
}
