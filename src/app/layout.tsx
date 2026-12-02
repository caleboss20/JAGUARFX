/**
 * Root layout: wraps EVERY page in the app.
 *
 * This is a Server Component (the default in the App Router), so it renders
 * on the server and ships zero JavaScript to the browser by itself.
 * Keep it lean: fonts, global CSS, metadata, and the <html>/<body> shell.
 */
import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono, Outfit } from "next/font/google";
import { siteConfig } from "@/config/site";
import "./globals.css";

// next/font downloads the fonts at BUILD time and self-hosts them,
// so there is no request to Google at runtime and no layout shift.
const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });
// Display font for big headlines only: geometric and confident, in the same
// family of style as TradingView's headline font. UI text stays in Geist.
const outfit = Outfit({ variable: "--font-outfit", subsets: ["latin"] });

export const metadata: Metadata = {
  // "%s | Jaguar" lets each page set just its own title, e.g. "Journal | Jaguar".
  title: {
    default: `${siteConfig.name} | ${siteConfig.tagline}`,
    template: `%s | ${siteConfig.name}`,
  },
  description: siteConfig.description,
  metadataBase: new URL(siteConfig.url),
};

export const viewport: Viewport = {
  themeColor: "#0a0a0b", // matches --color-background so mobile browser chrome blends in
  // Lets the page extend under the iPhone notch/home bar; we then use
  // env(safe-area-inset-*) padding so fixed bars (e.g. MobileTabBar) stay clear of them.
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} ${outfit.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
