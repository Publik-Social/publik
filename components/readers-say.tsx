import Link from "next/link";
import { Person } from "@/components/person";
import type { Introduction } from "@/lib/introduction-shape";

/** What readers say to their friends about her: their words first and largest, then who they are. In a column beside the sign-up, or across her page. */
export function ReadersSay({ all, across = false, className = "" }: { all: Introduction[]; across?: boolean; className?: string }) {
  if (!all.length) return null;
  return (
    <section aria-label="From readers" className={className}>
      <ul className={across ? `grid gap-8 border-t pt-8 sm:gap-10 sm:pt-10 ${["", "", "sm:grid-cols-2", "sm:grid-cols-[1.4fr_1fr_1fr]"][all.length] ?? ""}` : "grid gap-8 sm:gap-10"}>
        {all.map((i, n) => (
          <li key={i.id} className={n === 0 ? "" : across ? "max-sm:border-t max-sm:pt-7" : "border-t pt-7 sm:pt-9"}>
            <Link
              href={`/r/${i.id}`}
              className={`block font-serif tracking-[-0.018em] break-words whitespace-pre-line text-pretty hover:underline hover:decoration-1 hover:underline-offset-4 ${i.words.length > 260 ? "text-[20px] leading-[1.4]" : n === 0 ? "text-[29px] leading-[1.2] sm:text-[36px] sm:leading-[1.18]" : "text-[23px] leading-[1.27] sm:text-[25px]"}`}
            >
              {i.words}
            </Link>
            <Person src={i.face ? `/r/${i.id}/face` : null} name={i.name} line={i.about} className="mt-4" />
          </li>
        ))}
      </ul>
    </section>
  );
}
