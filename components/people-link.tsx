"use client";

import { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Users } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";

/** The feed's way to People. "/" goes there too, ready to type a full username. */
export function PeopleLink() {
  const router = useRouter();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey || document.querySelector("dialog[open]")) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      e.preventDefault();
      router.push("/people?new=1");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router]);
  return (
    <Link href="/people" className={buttonVariants({ variant: "secondary", size: "sm", className: "font-sans tracking-normal normal-case" })}>
      <Users className="size-4" strokeWidth={2} />
      People
    </Link>
  );
}
