import type { Metadata } from "next";
import "./globals.css";
import { config } from "@/lib/config";

export const metadata: Metadata = {
  title: "Publik",
  description: `Calm home on its own domain — ${config.displayHandle}`,
};

export default function RootLayout({
  children,
  modal,
}: Readonly<{
  children: React.ReactNode;
  modal: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        {/* without JS the mobile pane toggle can't switch — show both panes instead */}
        <noscript>
          <style dangerouslySetInnerHTML={{ __html: "[data-pane]{display:flex !important;}" }} />
        </noscript>
      </head>
      <body className="font-mono antialiased">
        {children}
        {modal}
      </body>
    </html>
  );
}
