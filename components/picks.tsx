import { ActorAvatar } from "@/components/actor-avatar";
import { Person } from "@/components/person";
import { isList, sizes } from "@/lib/pick-size";
import { pickView, type Lead, type Pick } from "@/lib/pick-view";

const UNDER = "group-hover:underline group-hover:decoration-1 group-hover:underline-offset-4";
const words = "font-serif text-[17px] leading-[1.5] whitespace-pre-line text-ink-2 sm:text-[18px]";

/** An essay's picks on its page, as in its email: posts and links she passes on, each as what it is and as large as she chose. */
export function Picks({ heading, items, className = "" }: { heading: string; items: Pick[]; className?: string }) {
  const list = isList(items);
  const shown = sizes(items);
  const leads: Record<Lead["as"], (large: boolean) => string> = {
    quote: () => `italic leading-[1.22] tracking-[-0.015em] text-balance ${list ? "text-[24px]" : "text-[31px] sm:text-[36px]"}`,
    big: () => `leading-[1.27] tracking-[-0.015em] whitespace-pre-line ${list ? "text-[22px]" : "text-[29px] sm:text-[34px]"}`,
    title: (large) => `leading-[1.2] tracking-[-0.015em] ${large ? "text-[31px] sm:text-[34px]" : list ? "text-[21px]" : "text-[25px] sm:text-[27px]"}`,
    text: () => "text-[19px] leading-[1.5] whitespace-pre-line text-ink-2",
  };
  return (
    <section aria-label={heading || "Picks"} className={className}>
      {heading && <h2 className="mb-6 font-serif text-[30px] leading-[1.15] tracking-[-0.022em] sm:text-[34px]">{heading}</h2>}
      {items.map((item, n) => {
        const first = n === 0;
        if (item.kind === "heading") {
          return (
            <h3 key={item.id} className={`font-serif text-[25px] leading-tight tracking-[-0.018em] ${first ? "" : "mt-8 border-t pt-8"}`}>
              {item.title}
            </h3>
          );
        }
        const under = items[n - 1]?.kind === "heading";
        const large = shown[n] === "large";
        const { lead, under: line, credit, by, reader, over, marked } = pickView(item);
        const why = item.why && <span className={`block ${words}`}>{item.why}</span>;
        // eslint-disable-next-line @next/next/no-img-element
        const picture = large && <img src={`/api/letter/${item.id}`} alt="" loading="lazy" className="w-full rounded-(--r-media) bg-muted" />;
        return (
          <a
            key={item.id}
            href={item.url ?? undefined}
            {...(item.post?.mine ? {} : { target: "_blank", rel: "nofollow noopener noreferrer" })}
            className={`group block ${first ? "" : under ? "mt-4" : list ? "mt-6" : "mt-7 border-t pt-7"}`}
          >
            {reader === "comment" && (
              <span className="block font-serif">
                <span className="mb-2.5 block font-sans text-[14px] text-muted-foreground">{over}</span>
                {marked && (
                  <span className="mb-2.5 block text-[16.5px] leading-[1.6] text-ink-2">
                    <span className="rounded-[5px] bg-mark box-decoration-clone px-1 py-0.5">{marked}</span>
                  </span>
                )}
                {lead && <span className={`block break-words ${UNDER} ${leads[lead.as](false)}`}>{lead.text}</span>}
                <Person name={by!.name} className="mt-3.5" />
                {why && <span className="mt-4 block">{why}</span>}
              </span>
            )}
            {reader === "meet" && (
              <span className="flex items-center gap-5 sm:gap-7">
                {by!.face && <ActorAvatar src={`/api/letter/${item.id}?face`} name={by!.name} size={136} />}
                <span className="block min-w-0">
                  <span className="block text-[14px] text-muted-foreground">{over}</span>
                  <span className={`mt-0.5 block font-serif text-[31px] leading-[1.1] tracking-[-0.02em] sm:text-[36px] ${UNDER}`}>{by!.name}</span>
                  {by!.from && <span className="mt-1 block text-[14px] text-muted-foreground">{by!.from}</span>}
                  {why && <span className="mt-2.5 block">{why}</span>}
                  <span className="mt-2 block text-[14px] text-muted-foreground underline underline-offset-[3px]">{credit}</span>
                </span>
              </span>
            )}
            {/* hers comes first when it's about someone else's: then nobody has to wonder who is talking */}
            {!reader && by && why && <span className="mb-4 block">{why}</span>}
            {!reader && by && (
              <span className="mb-3.5 flex items-center gap-3">
                <ActorAvatar src={by.face ? `/api/letter/${item.id}?face` : null} name={by.name} handle={item.post?.handle} size={36} />
                <span className="min-w-0">
                  <span className="block truncate text-[15px] leading-5 font-semibold">{by.name}</span>
                  <span className="block truncate text-[13.5px] leading-5 text-muted-foreground">{by.from}</span>
                </span>
              </span>
            )}
            {!by && picture && <span className="mb-4 block">{picture}</span>}
            {!reader && <span className="flex items-start justify-between gap-5">
              <span className="block min-w-0">
                {lead && <span className={`block font-serif break-words ${lead.as === "text" ? "" : UNDER} ${leads[lead.as](large)}`}>{lead.text}</span>}
                {line && !(item.why && !by) && <span className={`mt-1.5 line-clamp-3 ${words}`}>{line}</span>}
                {!by && why && <span className="mt-1.5 block">{why}</span>}
                {credit && <span className={`block truncate text-[13.5px] text-muted-foreground ${lead ? "mt-1.5" : ""}`}>{credit}</span>}
              </span>
              {shown[n] === "small" && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={`/api/letter/${item.id}?square`} alt="" loading="lazy" className="mt-1 size-[112px] shrink-0 rounded-[14px] bg-muted sm:size-[136px]" />
              )}
            </span>}
            {by && picture && <span className="mt-4 block">{picture}</span>}
          </a>
        );
      })}
    </section>
  );
}
