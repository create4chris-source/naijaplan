import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import type { ReactNode } from "react";
import { light } from "@/theme/colours";
import "./globals.css";

/** Screens use Plus Jakarta Sans. The file holds Latin, the naira sign and the dotted Nigerian letters. */
const jakarta = localFont({ variable: "--font-jakarta", display: "swap", src: [{ path: "./fonts/plus-jakarta-sans-ng-400-800.woff2", weight: "400 800" }] });
/** Drawings only: room labels are sized for this one. Fetched when a drawing is on the page. */
const barlow = localFont({ variable: "--font-barlow", display: "swap", preload: false, src: [{ path: "./fonts/barlow-latin-400-normal.woff2", weight: "400" }, { path: "./fonts/barlow-latin-600-normal.woff2", weight: "600" }] });

/** Used for link previews. Set NEXT_PUBLIC_SITE_URL if you host your own copy. */
const site = process.env.NEXT_PUBLIC_SITE_URL ?? "https://naijaplan.pages.dev";
export const metadata: Metadata = {
  metadataBase: new URL(site),
  title: { default: "NaijaPlan: floor plans that fit your plot", template: "%s | NaijaPlan" },
  description: "Enter your plot and the house you want. Get three floor plans that fit the land, with setbacks and coverage checked. Free, for Nigerian plots.",
  openGraph: { type: "website", siteName: "NaijaPlan", locale: "en_NG", images: [{ url: "/og.png", width: 1200, height: 630, alt: "A floor plan drawn by NaijaPlan" }] },
  appleWebApp: { capable: true, title: "NaijaPlan", statusBarStyle: "default" },
  twitter: { card: "summary_large_image" },
};
export const viewport: Viewport = { themeColor: light.paper, width: "device-width", initialScale: 1 };

/** Chrome offers its install prompt once, maybe before our code has loaded. */
const KEEP_INSTALL = 'addEventListener("beforeinstallprompt",function(e){e.preventDefault();window.__install=e;dispatchEvent(new Event("naijaplan-install"))})';

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en-NG" className={`${jakarta.variable} ${barlow.variable}`} suppressHydrationWarning>
      <body>
        <script dangerouslySetInnerHTML={{ __html: KEEP_INSTALL }} />
        <a href="#main" className="sr-only z-50 bg-raised px-4 py-3 font-semibold focus:not-sr-only focus:absolute">Skip to content</a>
        {children}
      </body>
    </html>
  );
}
