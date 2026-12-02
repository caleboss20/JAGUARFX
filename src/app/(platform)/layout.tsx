/**
 * Layout for the logged-in trading platform (dashboard, trade, journal...).
 *
 * "(platform)" is a route group, so URLs stay clean: /dashboard, /journal.
 * Layouts persist across navigation: moving from /dashboard to /journal
 * keeps the sidebar mounted and only swaps the page content.
 *
 * Desktop-first for now (PRODUCT DECISION):
 *   - < lg (phones, tablets): <DesktopOnlyNotice /> "Open Jaguar on your laptop"
 *     for EVERY platform page. The phone version (bottom tab bar, see
 *     MobileTabBar in platform-nav.tsx) comes later.
 *   - >= lg (laptop / desktop): collapsible left sidebar + the page
 *
 * <main> has no padding: each page sets its own, because the Trade page is
 * a full-bleed workspace while the others are regular padded pages.
 *
 * TODO (auth milestone): redirect visitors who aren't signed in.
 */
import { DesktopOnlyNotice } from "@/components/layout/desktop-only-notice";
import { PlatformSidebar } from "@/components/layout/platform-sidebar";

export default function PlatformLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      {/* Phones and tablets */}
      <div className="lg:hidden">
        <DesktopOnlyNotice />
      </div>

      {/* Laptop / desktop */}
      <div className="hide-scrollbars hidden min-h-dvh lg:flex">
        <PlatformSidebar />
        {/* min-w-0 stops wide content (tables, charts) from stretching the page sideways. */}
        <main className="min-w-0 flex-1">{children}</main>
      </div>
    </>
  );
}
