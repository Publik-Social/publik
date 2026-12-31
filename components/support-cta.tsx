import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";

/** Under an essay, for visitors, when she takes paid support. */
export function SupportCta({ name }: { name: string }) {
  const first = name.split(/\s+/)[0];
  return (
    <section
      aria-label={`Support ${name}`}
      className="mt-9 flex items-center justify-between gap-x-6 gap-y-4 rounded-(--r-panel) border bg-card px-[18px] py-[18px] max-sm:flex-col max-sm:items-start sm:px-7"
    >
      <p className="font-serif text-[18px] leading-[1.4] text-ink-2">
        Glad you read this? You can support {first}&rsquo;s work with a few euros a month.
      </p>
      <Link href="/support" className={buttonVariants({ variant: "secondary" })}>
        Support {first}
      </Link>
    </section>
  );
}
