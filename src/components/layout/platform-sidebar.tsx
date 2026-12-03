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
import {
  ChevronsLeft,
  ChevronsRight,
  CircleUserRound,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  Sun,
} from "lucide-react";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { Suspense, useSyncExternalStore } from "react";
import { JaguarMark } from "@/components/brand/jaguar-mark";
import { Logo } from "@/components/layout/logo";
import { SidebarNav } from "@/components/layout/platform-nav";
import { toggleTheme, useIsDark } from "@/components/theme/theme-toggle";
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
    <aside className="border-border bg-surface sidebar-collapsed:w-14 sidebar-hidden:w-4 sticky top-0 z-30 flex h-dvh w-44 shrink-0 flex-col border-r transition-[width] duration-200 ease-out">
      {/* ---- Logo: full when expanded, just the mark when collapsed ---- */}
      <div className="sidebar-hidden:hidden shrink-0 px-3.5 pt-4 pb-1">
        <div className="sidebar-collapsed:justify-center flex items-center">
          <Logo className="sidebar-collapsed:hidden [&_span]:text-[1.05rem] [&_svg]:size-5" />
          <Link
            href="/"
            aria-label={`${siteConfig.name} home`}
            className="sidebar-collapsed:flex hidden"
          >
            <JaguarMark className="size-5" />
          </Link>
        </div>
      </div>

      <div className="no-scrollbar sidebar-hidden:hidden flex-1 overflow-y-auto px-2.5 pt-3">
        {/* The nav reads the URL (usePathname): on dynamic pages like /journal/[id]
            that's only known at request time, so it streams in (Next.js 16). */}
        <Suspense fallback={null}>
          <SidebarNav />
        </Suspense>
      </div>

      {/* ---- Bottom: the same rows as the nav (like EdgeFlo) ---- */}
      <div className="sidebar-hidden:hidden flex shrink-0 flex-col gap-0.5 px-2.5 pt-2 pb-3">
        <button
          type="button"
          onClick={() => setState(collapsed ? "expanded" : "collapsed")}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          title={
            collapsed ? "Expand: show page names" : "Collapse: icons only, more room for charts"
          }
          aria-expanded={!collapsed}
          className={ROW}
        >
          {collapsed ? (
            <PanelLeftOpen className="size-[15px] shrink-0" />
          ) : (
            <PanelLeftClose className="size-[15px] shrink-0" />
          )}
          <span className="sidebar-collapsed:sr-only">Collapse</span>
        </button>
        <button
          type="button"
          onClick={() => hideSidebar(state)}
          aria-label="Hide sidebar"
          title="Hide the sidebar completely"
          className={ROW}
        >
          <ChevronsLeft className="size-[15px] shrink-0" />
          <span className="sidebar-collapsed:sr-only">Hide sidebar</span>
        </button>
        <ThemeRow />
        <Suspense fallback={null}>
          <SettingsRow />
        </Suspense>
        {/* Profile: your account and sync, coming later */}
        <span
          title="Profile: your account, coming soon"
          className={cn(
            ROW,
            "text-muted/60 hover:text-muted/60 cursor-default hover:bg-transparent",
          )}
        >
          <CircleUserRound className="size-[15px] shrink-0" />
          <span className="sidebar-collapsed:sr-only">Profile</span>
          <span className="bg-foreground/5 sidebar-collapsed:hidden ml-auto rounded px-1.5 text-[9.5px] font-semibold tracking-wide uppercase">
            Soon
          </span>
        </span>
      </div>

      {/* ---- Hidden: a thin rail with the show button ---- */}
      {hidden && (
        <button
          type="button"
          onClick={showAgain}
          aria-label="Show sidebar"
          title="Show the sidebar"
          className="text-muted hover:text-foreground hover:bg-foreground/5 grid h-full w-full place-items-center"
        >
          <ChevronsRight className="size-3.5" />
        </button>
      )}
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

const ROW =
  "text-muted hover:text-foreground hover:bg-foreground/[0.04] sidebar-collapsed:justify-center sidebar-collapsed:px-0 flex h-8 w-full items-center gap-2.5 rounded-md px-2.5 text-[12.5px] transition-colors";

/** Settings, highlighted like a nav item when you're on it. */
function SettingsRow() {
  const active = usePathname() === "/settings";
  return (
    <Link
      href="/settings"
      title="Settings"
      aria-current={active ? "page" : undefined}
      className={cn(
        ROW,
        active && "bg-brand/15 text-brand-ink hover:bg-brand/15 hover:text-brand-ink font-semibold",
      )}
    >
      <Settings className="size-[15px] shrink-0" />
      <span className="sidebar-collapsed:sr-only">Settings</span>
    </Link>
  );
}

/** "Theme: Light" row: click to switch. */
function ThemeRow() {
  const dark = useIsDark();
  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
      title={dark ? "Switch to light mode" : "Switch to dark mode"}
      className={ROW}
    >
      {dark ? <Sun className="size-[15px] shrink-0" /> : <Moon className="size-[15px] shrink-0" />}
      <span className="sidebar-collapsed:sr-only">Theme: {dark ? "Dark" : "Light"}</span>
    </button>
  );
}
