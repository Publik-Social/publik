import Link from "next/link";
import type { RemoteArticle } from "@/lib/social";

/** Someone's article in the feed: opens in Publik's reader (/read), or on their site when we can't. */
export function RemoteArticleCard({
  article,
  readHref,
  teaser,
  image,
  asPage = false,
  byline = false,
  lead = false,
  blog = false,
}: {
  /** in columns, where the line above already says Essay */
  asPage?: boolean;
  /** in columns, under the writer's picture and name (a repost): stands further from it */
  byline?: boolean;
  /** from a blog's feed: it may be news, a letter or a video, so only its site is named */
  blog?: boolean;
  /** large, at the top of a page; its picture stands above (LeadPicture) */
  lead?: boolean;
  article: RemoteArticle;
  readHref: string | null;
  teaser: string | null;
  image: string | null;
}) {
  const host = (() => {
    try {
      return new URL(article.url).host;
    } catch {
      return null;
    }
  })();
  if (lead) {
    const link = readHref ? { href: readHref } : { href: article.url, target: "_blank", rel: "noopener noreferrer" };
    return (
      <>
        <h3 className="mt-2.5 max-w-[17ch] font-display text-[34px] leading-none tracking-[-0.022em] text-balance sm:text-[48px]">
          <Link {...link} className="hover:underline hover:decoration-1 hover:underline-offset-[6px]">
            {article.title}
          </Link>
        </h3>
        {teaser && <p className="mt-3 line-clamp-6 max-w-[52ch] font-serif text-[17px] leading-[1.5] text-ink-2">{teaser}</p>}
        <Link {...link} className="mt-[18px] mb-2 inline-flex items-center gap-1.5 border-b border-current pb-[3px] text-[14px] font-medium">
          Read the essay <span aria-hidden>→</span>
        </Link>
      </>
    );
  }
  const className = `group grid grid-cols-[minmax(0,1fr)_auto] gap-4 ${asPage ? (byline ? "mt-2.5" : "mt-1") : "mt-3 border-t pt-3.5"}`;
  const body = (
    <>
      <span className="min-w-0">
        {!asPage && (
          <span className="block font-mono text-[11px] font-medium tracking-[0.06em] text-highlight uppercase">
            {blog ? host?.replace(/^www\./, "") : `Essay${host ? ` · ${host}` : ""}`}
          </span>
        )}
        <span className="mt-2.5 line-clamp-3 font-serif text-[25px] leading-[1.06] tracking-[-0.02em] text-balance text-foreground group-hover:underline group-hover:decoration-1 group-hover:underline-offset-4">
          {article.title}
        </span>
        {teaser && (
          <span className="mt-1.5 line-clamp-3 font-serif text-[14.5px] leading-[1.45] text-muted-foreground italic">{teaser}</span>
        )}
      </span>
      {image && (
        /* eslint-disable-next-line @next/next/no-img-element */
        <img src={image} alt="" loading="lazy" onError={(e) => (e.currentTarget.style.display = "none")} className="h-full min-h-[96px] w-[92px] self-stretch rounded-[10px] bg-muted object-cover" />
      )}
    </>
  );
  return readHref ? (
    <Link href={readHref} className={className}>
      {body}
    </Link>
  ) : (
    <a href={article.url} target="_blank" rel="noopener noreferrer" className={className}>
      {body}
    </a>
  );
}
