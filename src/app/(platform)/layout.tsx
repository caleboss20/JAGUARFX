/**
 * Layout for the logged-in trading platform (dashboard, trade, journal...).
 *
 * "(platform)" is a route group, so URLs stay clean: /dashboard, /journal.
 * Layouts persist across navigation: moving from /dashboard to /journal
 * keeps the sidebar mounted and only swaps the page content.
 *
 * Responsive behaviour (mobile-first):
 *   - < md (phones):   slim top bar with the logo + bottom tab bar
 *   - >= md (tablet+): collapsible left sidebar, no top bar
 *
 * <main> has no padding: each page sets its own, because the Trade page is
 * a full-bleed workspace while the others are regular padded pages.
 *
 * TODO (auth milestone): redirect visitors who aren't signed in.
 */
import { Logo } from "@/components/layout/logo";
import { MobileTabBar } from "@/components/layout/platform-nav";
import { PlatformSidebar } from "@/components/layout/platform-sidebar";
import { ThemeToggle } from "@/components/theme/theme-toggle";

export default function PlatformLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh">
      {/* Desktop / tablet sidebar */}
      <PlatformSidebar />

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile top bar */}
        <header className="border-border bg-background/80 sticky top-0 z-30 flex h-14 items-center justify-between border-b px-4 backdrop-blur md:hidden">
          <Logo />
          <ThemeToggle />
        </header>

        {/* min-w-0 stops wide content (tables, charts) from stretching the page sideways. */}
        <main className="min-w-0 flex-1">{children}</main>
      </div>

      <MobileTabBar />
    </div>
  );
}
