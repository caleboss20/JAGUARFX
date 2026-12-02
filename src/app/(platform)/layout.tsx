/**
 * Layout for the logged-in trading platform (dashboard, trade, journal...).
 *
 * "(platform)" is a route group, so URLs stay clean: /dashboard, /journal.
 * Layouts persist across navigation: when moving from /dashboard to /journal
 * the sidebar is NOT re-rendered, only the page content changes.
 *
 * TODO (auth milestone): redirect visitors who aren't signed in.
 */
import { Logo } from "@/components/layout/logo";
import { SidebarNav } from "@/components/layout/sidebar-nav";

export default function PlatformLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen">
      <aside className="border-border bg-surface hidden w-60 shrink-0 flex-col gap-6 border-r p-4 md:flex">
        <Logo />
        <SidebarNav />
      </aside>
      <main className="flex-1 p-6">{children}</main>
    </div>
  );
}
