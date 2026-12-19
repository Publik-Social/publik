import type { Metadata, Viewport } from "next";
import "./globals.css";
import { config } from "@/lib/config";

export const metadata: Metadata = {
  title: "Publik",
  description: `Calm home on its own domain — ${config.displayHandle}`,
  // feed readers find the articles from any page
  alternates: { types: { "application/rss+xml": `${config.origin.replace(/\/$/, "")}/feed.xml` } },
};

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
      </body>
    </html>
  );
}
