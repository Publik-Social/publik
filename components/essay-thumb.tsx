/** An essay's own picture beside its title in a list. Nothing for one without a picture. */
export function EssayThumb({ cover }: { cover: string | null }) {
  if (!cover) return null;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={`/api/media/${cover}/email?cut=square`} alt="" loading="lazy" className="mr-1 size-12 shrink-0 rounded-[10px] bg-muted object-cover" />;
}
