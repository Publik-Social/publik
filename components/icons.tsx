import type { SVGProps } from "react";

/**
 * Publik's own icons.
 *
 * The actions are built from the same arch as the avatars, the home door
 * and the media icon: an arched speech bubble to reply, two arcs to repost,
 * a heart with arched lobes to like, an arch with an arrow leaving it to
 * share, and an arch with a plus for a story. The header set (bell, moon,
 * sun, search) matches: thin 1.4 strokes, round ends. lucide stays for
 * utility icons only.
 *
 * Same call shape as lucide (`className`, `strokeWidth`), sized by class.
 */
type IconProps = Omit<SVGProps<SVGSVGElement>, "children"> & { strokeWidth?: number };

function Svg({ strokeWidth = 1.4, className, children, ...rest }: IconProps & { children: React.ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className={className}
      {...rest}
    >
      {children}
    </svg>
  );
}

/** Reply: a speech bubble shaped like an arch. */
export function ReplyMark(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M5 20.5V11a7 7 0 0 1 14 0v4a2.5 2.5 0 0 1-2.5 2.5H8.6Z" />
    </Svg>
  );
}

/** Repost: two arcs passing it round. */
export function RepostMark(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M4.5 13v-1.5a6.5 6.5 0 0 1 11.3-4.4" />
      <path d="m16.4 3.8-.3 3.6-3.6-.3" />
      <path d="M19.5 11v1.5a6.5 6.5 0 0 1-11.3 4.4" />
      <path d="m7.6 20.2.3-3.6 3.6.3" />
    </Svg>
  );
}

/** Like: a heart with arched lobes. "On" is filled in the accent colour (pass fill="currentColor"). */
export function LikeMark(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M12 20 5.3 13.1A4.3 4.3 0 0 1 4 10V9.5a4 4 0 0 1 8 0 4 4 0 0 1 8 0v.5a4.3 4.3 0 0 1-1.3 3.1Z" />
    </Svg>
  );
}

/** Share: an arrow leaving an arch. */
export function ShareMark(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M4.5 20.5V13a5.5 5.5 0 0 1 5.5-5.5" />
      <path d="M15.5 16.5v4M3 20.5h14" />
      <path d="m10.5 13.5 9-9M14 4.5h5.5V10" />
    </Svg>
  );
}

/** Story: a plus inside an arch. */
export function StoryMark(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M5 20.5V11a7 7 0 0 1 14 0v9.5Z" />
      <path d="M12 10.5v6.5M8.75 13.75h6.5" />
    </Svg>
  );
}

/** Mention: an @ drawn in the same hand. */
export function MentionMark(props: IconProps) {
  return (
    <Svg {...props}>
      <circle cx="12" cy="12" r="3.6" />
      <path d="M15.6 9v4.4a2.3 2.3 0 0 0 4.4.9A8.5 8.5 0 1 0 16.4 19" />
    </Svg>
  );
}

export function BellIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15L6 16ZM10 20.5a2 2 0 0 0 4 0" />
    </Svg>
  );
}

export function MoonIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z" />
    </Svg>
  );
}

export function SunIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" />
    </Svg>
  );
}

export function SearchIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <circle cx="11" cy="11" r="6.5" />
      <path d="m20 20-4.2-4.2" />
    </Svg>
  );
}

/** Home: an arched doorway. */
export function HomeIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M4.5 20.5V11a7.5 7.5 0 0 1 15 0v9.5Z" />
      <path d="M10 20.5v-5h4v5" />
    </Svg>
  );
}

export function PlusIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M12 5v14M5 12h14" />
    </Svg>
  );
}

/** Media: a picture in an arch. */
export function MediaIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M4.5 19.5V10a7.5 7.5 0 0 1 15 0v9.5Z" />
      <circle cx="14.5" cy="10" r="1.4" />
      <path d="m4.8 17.5 4.7-4.5 4 3.6 2-1.8 4 3.2" />
    </Svg>
  );
}

/** Event: a page of a calendar with one day marked. */
export function EventIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M7 5h10a3 3 0 0 1 3 3v9a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3ZM8.5 3v3.5M15.5 3v3.5M4 10h16" />
      <path d="M12 14.8v.4" strokeWidth={2.4} />
    </Svg>
  );
}

/** Essay: lines of text, the last ones short. */
export function EssayIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M5 5.5h14M5 10h14M5 14.5h9M5 19h6" />
    </Svg>
  );
}
