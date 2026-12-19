import type { SVGProps } from "react";

/**
 * Publik's own icons (design round 3, set B "Marks", chosen 2026-12-19).
 *
 * The actions are editorial proof marks instead of the speech bubble, loop
 * and heart every other app uses: a closing quote to reply, exchange arrows
 * to repost, an asterisk to like, a corner arrow to share and a crop-mark
 * plus for a story. The header set (bell, moon, sun, search) is drawn to
 * match: thin 1.4 strokes, round ends. lucide stays for utility icons only.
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

/** Reply: a closing quotation mark. */
export function ReplyMark(props: IconProps) {
  return (
    <Svg {...props}>
      <circle cx="8" cy="9" r="2.3" fill="currentColor" stroke="none" />
      <path d="M10.3 9c0 3.6-1.9 6.2-5.3 7.6" />
      <circle cx="16.5" cy="9" r="2.3" fill="currentColor" stroke="none" />
      <path d="M18.8 9c0 3.6-1.9 6.2-5.3 7.6" />
    </Svg>
  );
}

/** Repost: exchange arrows, up and down. */
export function RepostMark(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M8 19.5v-15M4.8 7.7 8 4.5l3.2 3.2" />
      <path d="M16 4.5v15M12.8 16.3l3.2 3.2 3.2-3.2" />
    </Svg>
  );
}

/** Like: an asterisk. "On" is shown with a heavier stroke and the accent colour. */
export function LikeMark(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M12 4v16M5.1 8l13.8 8M5.1 16l13.8-8" />
    </Svg>
  );
}

/** Share: a corner arrow leaving the frame. */
export function ShareMark(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M10.5 4.5h-6v15h15v-6" />
      <path d="M14 4.5h5.5V10M19.5 4.5 11 13" />
    </Svg>
  );
}

/** Story: a plus inside crop marks. */
export function StoryMark(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M12 4.5v15M4.5 12h15" />
      <path d="M4.5 4.5h3M16.5 4.5h3M4.5 19.5h3M16.5 19.5h3" opacity=".55" />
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

/** Essay: lines of text, the last ones short. */
export function EssayIcon(props: IconProps) {
  return (
    <Svg {...props}>
      <path d="M5 5.5h14M5 10h14M5 14.5h9M5 19h6" />
    </Svg>
  );
}
