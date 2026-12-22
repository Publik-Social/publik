import Link from "next/link";
import type { ReactNode } from "react";
import { FileText, HeartHandshake, Mail, Mic, Users } from "lucide-react";
import { SideShell, type SideItem } from "@/components/side-shell";
import { listArticleDrafts } from "@/lib/articles";
import { managed, type Feature } from "@/lib/features";
import { listSchedules } from "@/lib/schedule";

const PAGES: Record<Feature, Pick<SideItem, "href" | "label" | "icon">> = {
  podcast: { href: "/manage/podcast", label: "Podcast", icon: Mic },
  groups: { href: "/manage/groups", label: "Groups", icon: Users },
  email: { href: "/manage/email", label: "Essays by email", icon: Mail },
  support: { href: "/manage/support", label: "Support", icon: HeartHandshake },
};

function essays(): SideItem {
  const planned = listSchedules().size;
  const drafts = listArticleDrafts().length - planned;
  const line = [drafts > 0 && `${drafts} ${drafts === 1 ? "draft" : "drafts"}`, planned > 0 && `${planned} planned`].filter(Boolean).join(", ");
  return { key: "essays", href: "/manage/essays", label: "Essays", line: line || "Drafts and planned essays", icon: FileText };
}

/** Manage: where she runs what she has turned on. A feature is listed once there is something to run. */
export function ManageShell(props: { current: "essays" | Feature; index?: boolean; heading?: string; back?: string; action?: ReactNode; children: ReactNode }) {
  const items: SideItem[] = [essays(), ...managed().map(({ key, line, count }) => ({ key, line, count, ...PAGES[key] }))];
  // the page being set up is in the list too, before it counts as running
  if (!items.some((i) => i.key === props.current)) items.push({ key: props.current, line: "Not finished", ...PAGES[props.current as Feature] });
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
