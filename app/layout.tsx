import type { Metadata, Viewport } from "next";
import "./globals.css";
import { config } from "@/lib/config";
import { feedUrl, getShow } from "@/lib/podcast";
import { getProfile } from "@/lib/profile";
import { PlayerPill } from "@/components/now-playing";
import { PLAUSIBLE, plausibleAccount, plausibleOn } from "@/lib/plausible";
import { VisitCounter } from "@/components/visit-counter";
import { ReloadOnUpdate } from "@/components/reload-on-update";

/** The site is the person (design round 3): her name is the title, her bio the description. */
export function generateMetadata(): Metadata {
  const profile = getProfile();
  const show = getShow();
  return {
    title: { default: profile.name, template: `%s · ${profile.name}` },
    description: profile.bio || config.displayHandle,
    // feed readers find the essays from any page; fediverse apps find her
    // account from a pasted link to the site ("loverus.se")
    alternates: {
      types: {
        "application/rss+xml": [
          { url: `${config.origin.replace(/\/$/, "")}/feed.xml`, title: profile.name },
          ...(show ? [{ url: feedUrl(), title: show.title }] : []),
        ],
        "application/activity+json": `${config.origin.replace(/\/$/, "")}/users/${config.handle}`,
      },
    },
  };
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
  modal,
}: Readonly<{
  children: React.ReactNode;
  modal: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* the two faces every page paints first; the rest load on demand (globals.css) */}
        <link rel="preload" href="/fonts/Geist-latin.woff2" as="font" type="font/woff2" crossOrigin="" />
        <link rel="preload" href="/fonts/Newsreader-latin.woff2" as="font" type="font/woff2" crossOrigin="" />
        <script
          dangerouslySetInnerHTML={{
            __html:
              'try{if(localStorage.getItem("publik-theme")==="dark"){document.documentElement.classList.add("dark")}}catch(e){}',
          }}
        />
      </head>
      <body className="font-sans antialiased">
        {children}
        {modal}
        {plausibleOn() && <VisitCounter about={plausibleAccount()?.server === PLAUSIBLE ? `${PLAUSIBLE}/data-policy` : PLAUSIBLE} />}
        <PlayerPill />
        <ReloadOnUpdate />
      </body>
    </html>
  );
}
