/**
 * Layout for the logged-in trading platform (dashboard, trade, journal...).
 *
 * "(platform)" is a route group, so URLs stay clean: /dashboard, /journal.
 * Layouts persist across navigation: moving from /dashboard to /journal
 * keeps the sidebar mounted and only swaps the page content.
 *
 * Responsive behaviour (mobile-first):
 *   - < md (phones):   slim top bar with the logo + bottom tab bar
 *   - >= md (tablet+): fixed left sidebar, no top bar
 *
 * TODO (auth milestone): redirect visitors who aren't signed in.
 */
import { Logo } from "@/components/layout/logo";
import { MobileTabBar, SidebarNav } from "@/components/layout/platform-nav";

export default function PlatformLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh">
      {/* Desktop / tablet sidebar */}
      <aside className="border-border bg-surface sticky top-0 hidden h-dvh w-60 shrink-0 flex-col gap-8 border-r p-4 md:flex">
        <Logo />
        <SidebarNav />
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile top bar */}
        <header className="border-border bg-background/80 sticky top-0 z-30 flex h-14 items-center border-b px-4 backdrop-blur md:hidden">
          <Logo />
        </header>

        {/*
          min-w-0 stops wide content (tables, charts) from stretching the page sideways.
          pb-24 on mobile leaves room so the bottom tab bar never covers content.
        */}
        <main className="min-w-0 flex-1 px-4 pt-6 pb-24 md:px-8 md:pb-8">{children}</main>
      </div>

      <MobileTabBar />
    </div>
  );
}
