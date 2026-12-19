import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { config } from "@/lib/config";

/** Inter variable, self-hosted — one voice, native fallbacks (design direction 2026-12-19). */
const inter = localFont({
  src: "../public/fonts/InterVariable.woff2",
  variable: "--font-inter",
  display: "swap",
  weight: "100 900",
});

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
    <html lang="en" className={inter.variable} suppressHydrationWarning>
      <head>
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
