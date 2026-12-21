import { ActorAvatar } from "@/components/actor-avatar";
import { profileHref } from "@/lib/people-href";

/** "Kevin Beaumont :verified:" → "Kevin Beaumont" */
export const cleanName = (name: string | null | undefined) => name?.replace(/:[\w-]+:/g, "").replace(/\s+/g, " ").trim() || null;

/** "mirah.se" from "@mira@mirah.se", else the host of their address */
export function placeOf(handle: string | null | undefined, uri: string): string {
  const fromHandle = handle?.split("@").filter(Boolean)[1];
  if (fromHandle) return fromHandle;
  try {
    return new URL(uri).host;
  } catch {
    return uri;
  }
}

/**
 * One person in the People sheet, drawn like a feed row's byline: arch
 * avatar, name, where they live, and one quiet action on the right.
 */
export function PersonRow({
  uri,
  handle,
  name,
  avatar,
  note,
  about,
  linkOut = false,
  action,
}: {
  uri: string;
  handle: string | null;
  name: string | null;
  avatar?: string | null;
  /** a small aside after the name ("Requested") */
  note?: string;
  /** a line on who they are (starter packs) */
  about?: string | null;
  /** link to their own server's profile instead of Publik's view (visitors) */
  linkOut?: boolean;
  action: React.ReactNode;
}) {
  const shown = cleanName(name) ?? handle?.split("@").filter(Boolean)[0] ?? placeOf(handle, uri);
  const href = linkOut ? uri : profileHref(handle, uri);
  return (
    <li className="flex items-center gap-3.5 py-3">
      <ActorAvatar src={avatar} name={shown} handle={handle ?? shown} size={36} />
      <span className="flex min-w-0 flex-1 flex-col leading-tight">
        <span className="flex min-w-0 items-baseline gap-2">
          {href ? (
            <a href={href} rel={linkOut ? "noopener" : undefined} className="truncate text-[15px] font-semibold hover:underline">
              {shown}
            </a>
          ) : (
            <span className="truncate text-[15px] font-semibold">{shown}</span>
          )}
          {note && <span className="shrink-0 text-[13.5px] text-muted-foreground">{note}</span>}
        </span>
        <span className="mt-0.5 truncate text-[13.5px] text-muted-foreground" title={handle ?? uri}>
          {linkOut && handle ? handle : placeOf(handle, uri)}
        </span>
        {about && <span className="mt-1 text-[14px] leading-snug text-ink-2">{about}</span>}
      </span>
      {action}
    </li>
  );
}
