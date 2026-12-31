import type { ReactNode } from "react";
import { CircleHelp, FolderInput, HardDrive, KeyRound, LockKeyhole, ToggleRight, UserRound } from "lucide-react";
import { settingsHelp } from "@/components/need-help";
import { SideShell, type SideItem } from "@/components/side-shell";
import { hostedBy } from "@/lib/email/config";

const pages = (): SideItem[] => [
  { key: "page", href: "/settings/page", label: "Edit your page", line: "Name, pictures, bio and links", icon: UserRound },
  { key: "privacy", href: "/settings/privacy", label: "Privacy and reading", line: "Who sees your posts, and what you see", icon: LockKeyhole },
  { key: "features", href: "/settings/features", label: "Features", line: "Podcast, groups, email, visitor numbers", icon: ToggleRight },
  { key: "import", href: "/settings/import", label: "Import", line: "Bring your work and your followers", icon: FolderInput },
  hostedBy()
    ? { key: "plan", href: "/settings/plan", label: "Plan and storage", line: "What you pay for and how much fits", icon: HardDrive }
    : { key: "plan", href: "/settings/plan", label: "Storage", line: "How much your uploads take up", icon: HardDrive },
  { key: "account", href: "/settings/account", label: "Account", line: "Password, your data, log out", icon: KeyRound },
  { key: "how", href: "/settings/how", label: "How Publik works", line: "Your username, followers and other apps", icon: CircleHelp },
];

/** Settings: how her Publik is set up. What she runs day to day is in Manage (components/manage-shell). */
export function SettingsShell(props: { current: "page" | "features" | "privacy" | "plan" | "import" | "account" | "how"; index?: boolean; heading?: string; back?: string; action?: ReactNode; children: ReactNode }) {
  return <SideShell title="Settings" home="/settings" items={pages()} footer={settingsHelp()} {...props} />;
}
