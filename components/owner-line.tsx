import Link from "next/link";

/** On her own page, above a section she runs in Manage. Visitors never get it. */
export function OwnerLine({ href }: { href: string }) {
  return (
    <p className="mb-6 flex items-center justify-between gap-4 text-[13.5px] text-muted-foreground">
      Only you see this line
      <Link href={href} className="font-medium text-highlight hover:underline">
        Manage
      </Link>
    </p>
  );
}
