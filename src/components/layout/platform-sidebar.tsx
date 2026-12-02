"use client";
/**
 * Collapsible sidebar for the trading platform (tablet and desktop).
 *
 *   expanded  (240px): logo + icon + label for each page
 *   collapsed (72px):  mark + icons only, so the chart gets the extra width
 *
 * The round toggle sits ON the border between the sidebar and the page
 * (vertically centred), like EdgeFlo / Linear. The choice is remembered.
 *
 * No flash on load: the state lives in a `data-sidebar="collapsed"` attribute
 * on <html>, which PREFS_SCRIPT (prefs-script.ts) applies before first paint.
 * All the collapsed styling is plain CSS via the `sidebar-collapsed:` variant
 * (globals.css), so the server HTML is already correct when it shows.
 */
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { useSyncExternalStore } from "react";
import { JaguarMark } from "@/components/brand/jaguar-mark";
import { Logo } from "@/components/layout/logo";
import { SidebarNav } from "@/components/layout/platform-nav";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { siteConfig } from "@/config/site";

import { SIDEBAR_STORAGE_KEY as STORAGE_KEY } from "@/components/theme/prefs-script";

function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-sidebar"],
  });
  return () => observer.disconnect();
}
const getCollapsed = () => document.documentElement.dataset.sidebar === "collapsed";
const getServerCollapsed = () => false;

export function PlatformSidebar() {
  const collapsed = useSyncExternalStore(subscribe, getCollapsed, getServerCollapsed);

  function toggle() {
    const html = document.documentElement;
    if (collapsed) delete html.dataset.sidebar;
    else html.dataset.sidebar = "collapsed";
    try {
      localStorage.setItem(STORAGE_KEY, collapsed ? "expanded" : "collapsed");
    } catch {
      // Storage blocked: the toggle still works for this visit.
    }
  }

  return (
    <aside className="border-border bg-surface sidebar-collapsed:w-14 sticky top-0 z-30 flex h-dvh w-44 shrink-0 flex-col border-r transition-[width] duration-200 ease-out">
      {/* ---- Logo: full when expanded, just the mark when collapsed ---- */}
      <div className="sidebar-collapsed:justify-center flex h-14 shrink-0 items-center px-3.5">
        <Logo className="sidebar-collapsed:hidden [&_span]:text-[1.2rem] [&_svg]:size-6" />
        <Link
          href="/"
          aria-label={`${siteConfig.name} home`}
          className="sidebar-collapsed:flex hidden"
        >
          <JaguarMark className="size-6" />
        </Link>
      </div>

      <div className="no-scrollbar flex-1 overflow-y-auto px-2.5 pt-3">
        <SidebarNav />
      </div>

      <div className="sidebar-collapsed:justify-center flex shrink-0 items-center gap-2 px-2.5 py-3">
        <ThemeToggle />
        <span className="text-muted sidebar-collapsed:hidden text-[12px]">Theme</span>
      </div>

      {/* ---- Collapse toggle, sitting on the border ---- */}
      <button
        type="button"
        onClick={toggle}
        aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        aria-expanded={!collapsed}
        className="border-border bg-surface text-muted hover:text-foreground hover:border-foreground/30 absolute top-1/2 -right-3 z-10 grid size-6 -translate-y-1/2 place-items-center rounded-full border shadow-sm transition-colors"
      >
        <ChevronLeft className="sidebar-collapsed:rotate-180 size-3.5 transition-transform duration-200" />
      </button>
    </aside>
  );
}
