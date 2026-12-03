/**
 * Layout for public marketing pages (homepage, pricing, about...).
 *
 * "(marketing)" is a ROUTE GROUP: the parentheses mean the folder name is NOT
 * part of the URL. `app/(marketing)/page.tsx` is served at "/".
 * Route groups let marketing pages and the platform have different layouts
 * (navbar vs. sidebar) without affecting URLs.
 *
 * `.site-public` (globals.css): the public site is always dark and uses the
 * Nacelle font, whatever theme the trader picked inside the platform.
 */
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { SmoothScroll } from "@/components/layout/smooth-scroll";

export default function MarketingLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="site-public flex min-h-full flex-1 flex-col">
      <SmoothScroll />
      <SiteHeader />
      <main className="flex-1">{children}</main>
      <SiteFooter />
    </div>
  );
}
