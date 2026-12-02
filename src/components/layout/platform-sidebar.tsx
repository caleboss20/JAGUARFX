"use client";
/**
 * Collapsible sidebar for the trading platform (tablet and desktop).
 *
 *   expanded  (wide):   logo + icon + label for each page
 *   collapsed (medium): mark + icons only, so the chart gets the extra width
 *   hidden:             no sidebar at all, the page uses the full width
 *
 * Two round toggles sit ON the border between the sidebar and the page:
 *   ‹ / ›   wide <-> medium
 *   « / »   hide the whole sidebar <-> bring it back at medium
 * The choice is remembered.
 *
 * No flash on load: the state lives in a `data-sidebar="collapsed"` attribute
 * on <html>, which PREFS_SCRIPT (prefs-script.ts) applies before first paint.
 * All the collapsed styling is plain CSS via the `sidebar-collapsed:` variant
 * (globals.css), so the server HTML is already correct when it shows.
 */
import Link from "next/link";
import { ChevronLeft, ChevronsLeft, ChevronsRight } from "lucide-react";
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
type SidebarState = "expanded" | "collapsed" | "hidden";
const getState = (): SidebarState =>
  (document.documentElement.dataset.sidebar as SidebarState | undefined) ?? "expanded";
const getServerState = (): SidebarState => "expanded";

function setState(next: SidebarState) {
  const html = document.documentElement;
  if (next === "expanded") delete html.dataset.sidebar;
  else html.dataset.sidebar = next;
  try {
    localStorage.setItem(STORAGE_KEY, next);
  } catch {
    // Storage blocked: the toggle still works for this visit.
  }
}

export function PlatformSidebar() {
  const state = useSyncExternalStore(subscribe, getState, getServerState);
  const collapsed = state === "collapsed";
  const hidden = state === "hidden";

  return (
    <aside className="border-border bg-surface sidebar-collapsed:w-14 sidebar-hidden:w-0 sidebar-hidden:border-r-0 sidebar-hidden:z-40 sticky top-0 z-30 flex h-dvh w-44 shrink-0 flex-col border-r transition-[width] duration-200 ease-out">
      {/* ---- Logo: full when expanded, just the mark when collapsed ---- */}
      <div className="sidebar-collapsed:justify-center sidebar-hidden:hidden flex h-14 shrink-0 items-center px-3.5">
        <Logo className="sidebar-collapsed:hidden [&_span]:text-[1.2rem] [&_svg]:size-6" />
        <Link
          href="/"
          aria-label={`${siteConfig.name} home`}
          className="sidebar-collapsed:flex hidden"
        >
          <JaguarMark className="size-6" />
        </Link>
      </div>

      <div className="no-scrollbar sidebar-hidden:hidden flex-1 overflow-y-auto px-2.5 pt-3">
        <SidebarNav />
      </div>

      <div className="sidebar-collapsed:justify-center sidebar-hidden:hidden flex shrink-0 items-center gap-2 px-2.5 py-3">
        <ThemeToggle />
        <span className="text-muted sidebar-collapsed:hidden text-[12px]">Theme</span>
      </div>

      {/* ---- Toggles, sitting on the border ---- */}
      {!hidden && (
        <button
          type="button"
          onClick={() => setState(collapsed ? "expanded" : "collapsed")}
          aria-label={collapsed ? "Widen sidebar" : "Narrow sidebar"}
          title={collapsed ? "Widen sidebar (show page names)" : "Narrow sidebar (icons only)"}
          aria-expanded={!collapsed}
          className={TOGGLE + " top-1/2 -translate-y-1/2"}
        >
          <ChevronLeft className="sidebar-collapsed:rotate-180 size-3.5 transition-transform duration-200" />
        </button>
      )}
      <button
        type="button"
        onClick={() => (hidden ? showAgain() : hideSidebar(state))}
        aria-label={hidden ? "Show sidebar" : "Hide sidebar"}
        title={hidden ? "Show sidebar" : "Hide sidebar completely"}
        className={
          TOGGLE + (hidden ? " !fixed top-4 left-0 z-50" : " top-1/2 translate-y-[calc(-50%+32px)]")
        }
      >
        {hidden ? <ChevronsRight className="size-3.5" /> : <ChevronsLeft className="size-3.5" />}
      </button>
    </aside>
  );
}

/** Hide completely, remembering the size it had (wide or narrow). */
function hideSidebar(current: SidebarState) {
  try {
    localStorage.setItem(BEFORE_HIDE_KEY, current);
  } catch {}
  setState("hidden");
}
/** Bring it back at the size it had before it was hidden. */
function showAgain() {
  let before: string | null = null;
  try {
    before = localStorage.getItem(BEFORE_HIDE_KEY);
  } catch {}
  setState(before === "expanded" ? "expanded" : "collapsed");
}
const BEFORE_HIDE_KEY = "jaguar-sidebar-before-hide";

const TOGGLE =
  "border-border bg-surface text-muted hover:text-foreground hover:border-foreground/30 absolute -right-3 z-10 grid size-6 place-items-center rounded-full border shadow-sm transition-colors";
