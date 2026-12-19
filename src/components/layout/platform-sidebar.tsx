"use client";
/**
 * Collapsible sidebar for the trading platform (tablet and desktop).
 *
 *   expanded  (wide):   logo + icon + label for each page
 *   collapsed (medium): mark + icons only, so the chart gets the extra width
 *   hidden:             no sidebar at all, the page uses the full width
 *
 * At the bottom, one account row opens a menu (like Claude's app) with
 * Settings, theme, "icons only" and "hide sidebar". When hidden, nothing
 * shows: hovering the left edge brings up an arrow that brings it back. The
 * choice is remembered.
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
  ChevronsUpDown,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  Sun,
  Mountain,
  PawPrint,
  LogIn,
  LogOut,
} from "lucide-react";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { Suspense, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { JaguarMark } from "@/components/brand/jaguar-mark";
import { Logo } from "@/components/layout/logo";
import { RealTradingNav, SidebarNav } from "@/components/layout/platform-nav";
import { toggleTheme, useIsDark } from "@/components/theme/theme-toggle";
import { siteConfig } from "@/config/site";
import { openWildMode } from "@/features/trade/wild";
import { openApex } from "@/features/trade/apex";
import { useAccount } from "@/features/auth/auth-store";
import { LogOutDialog } from "@/features/auth/components/log-out";
import { useProfile } from "@/features/auth/profile";
import { Avatar } from "@/features/auth/components/avatar";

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

/**
 * Icons only while the Trade page is open, unless you picked a size yourself.
 * Returns the undo, for when you leave the page.
 */
export function slimSidebar(): (() => void) | undefined {
  const chosen = () => {
    try {
      return localStorage.getItem(STORAGE_KEY);
    } catch {
      return null;
    }
  };
  if (chosen() || window.innerWidth < 1024) return;
  document.documentElement.dataset.sidebar = "collapsed";
  return () => {
    if (!chosen()) delete document.documentElement.dataset.sidebar;
  };
}

/**
 * Icons only while a page with its own side menu is open, such as a class
 * (the founder, 19 Dec 2026: Jaguar's sidebar folds so the class's menu shows).
 * Unlike slimSidebar it doesn't wait for a size picked before, because two wide
 * menus side by side leave too little room; it changes nothing saved, and it
 * leaves a hidden sidebar hidden. Returns the undo, which puts back what was
 * there unless the trader changed it meanwhile.
 */
export function foldSidebarForMenu(): (() => void) | undefined {
  const html = document.documentElement;
  const before = html.dataset.sidebar;
  if (before === "collapsed" || before === "hidden") return;
  html.dataset.sidebar = "collapsed";
  return () => {
    if (html.dataset.sidebar !== "collapsed") return;
    if (before === undefined) delete html.dataset.sidebar;
    else html.dataset.sidebar = before;
  };
}

export function PlatformSidebar() {
  const state = useSyncExternalStore(subscribe, getState, getServerState);
  const hidden = state === "hidden";

  return (
    <aside className="border-border bg-surface sidebar-collapsed:w-14 sidebar-hidden:w-0 sidebar-hidden:border-r-0 sticky top-0 z-30 flex h-dvh w-44 shrink-0 flex-col border-r transition-[width] duration-200 ease-out">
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

      {/* ---- Bottom: one account row; everything else lives in its menu ---- */}
      <div className="sidebar-hidden:hidden border-border shrink-0 border-t px-2.5 pt-2 pb-3">
        <Suspense fallback={null}>
          <RealTradingNav />
        </Suspense>
        <AccountMenu state={state} />
      </div>

      {/* ---- Hidden: nothing on screen. Hovering the left edge shows the arrow that brings it back ---- */}
      {hidden && (
        <button
          type="button"
          onClick={showAgain}
          aria-label="Show sidebar"
          title="Show the sidebar"
          className="group fixed top-0 left-0 z-40 flex h-dvh w-2.5 items-center outline-none"
        >
          <span className="border-border bg-surface text-foreground ml-1 grid size-7 -translate-x-2 place-items-center rounded-full border opacity-0 shadow-md transition-all duration-150 group-hover:translate-x-0 group-hover:opacity-100 group-focus-visible:translate-x-0 group-focus-visible:opacity-100">
            <ChevronsRight className="size-3.5" />
          </span>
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

const ITEM =
  "text-foreground/80 hover:text-foreground hover:bg-foreground/[0.05] flex h-8 w-full items-center gap-2.5 rounded-md px-2.5 text-[12.5px] transition-colors";

/**
 * The account row at the bottom of the sidebar (like Claude's own app): your
 * name, and a ⌃⌄ that opens a small menu with Settings, theme and the sidebar
 * controls. Keeps the sidebar calm and leaves room for more pages.
 * Closes on a click outside, on Escape, or after picking something.
 */
function AccountMenu({ state }: { state: SidebarState }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  /** The question before logging out. */
  const leaving = useRef<HTMLDialogElement>(null);
  const dark = useIsDark();
  const collapsed = state === "collapsed";
  const account = useAccount();
  const profile = useProfile();

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("pointerdown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const then = (fn: () => void) => () => {
    fn();
    setOpen(false);
  };

  return (
    <div ref={rootRef} className="relative">
      {open && (
        <div
          role="menu"
          aria-label="Account menu"
          className={cn(
            "border-border bg-surface absolute z-50 w-56 rounded-xl border p-1.5 shadow-lg",
            // Above the row when wide; beside it when the sidebar is icons-only.
            collapsed ? "bottom-0 left-full ml-2" : "bottom-full left-0 mb-2",
          )}
        >
          <p className="text-muted truncate px-2.5 pt-1 pb-1.5 text-[11px]">
            {account ? account.email : "Guest: saved in this browser only"}
          </p>
          <Suspense fallback={null}>
            <SettingsItem onPick={() => setOpen(false)} />
          </Suspense>
          <button type="button" role="menuitem" onClick={then(openWildMode)} className={ITEM}>
            <PawPrint className="size-[15px]" />
            Wild mode
          </button>
          <button type="button" role="menuitem" onClick={then(openApex)} className={ITEM}>
            <Mountain className="size-[15px]" />
            Apex
          </button>
          <button type="button" role="menuitem" onClick={toggleTheme} className={ITEM}>
            {dark ? <Sun className="size-[15px]" /> : <Moon className="size-[15px]" />}
            {dark ? "Light mode" : "Dark mode"}
          </button>
          <div className="bg-border mx-1 my-1 h-px" />
          <button
            type="button"
            role="menuitem"
            onClick={then(() => setState(collapsed ? "expanded" : "collapsed"))}
            className={ITEM}
          >
            {collapsed ? (
              <PanelLeftOpen className="size-[15px]" />
            ) : (
              <PanelLeftClose className="size-[15px]" />
            )}
            {collapsed ? "Show page names" : "Icons only"}
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={then(() => hideSidebar(state))}
            className={ITEM}
          >
            <ChevronsLeft className="size-[15px]" />
            Hide sidebar
          </button>
          <div className="bg-border mx-1 my-1 h-px" />
          {account ? (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                leaving.current?.showModal();
              }}
              className={ITEM}
            >
              <LogOut className="size-[15px]" />
              Log out
            </button>
          ) : (
            <Link href="/login" role="menuitem" onClick={() => setOpen(false)} className={ITEM}>
              <LogIn className="size-[15px]" />
              Log in or sign up
            </Link>
          )}
        </div>
      )}

      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        title="Settings, theme and sidebar"
        className={cn(
          "hover:bg-foreground/[0.05] sidebar-collapsed:justify-center sidebar-collapsed:px-0 flex h-10 w-full items-center gap-2.5 rounded-lg px-2 text-left transition-colors",
          open && "bg-foreground/[0.05]",
        )}
      >
        <Avatar name={profile?.name ?? "Trader"} picture={profile?.picture ?? null} />
        <span className="sidebar-collapsed:hidden min-w-0 flex-1">
          <span className="block truncate text-[12.5px] font-semibold">
            {profile?.name ?? "Trader"}
          </span>
          <span className="text-muted block text-[10.5px]">
            {account ? "Paper account" : "Guest"}
          </span>
        </span>
        <ChevronsUpDown className="text-muted sidebar-collapsed:hidden size-3.5 shrink-0" />
      </button>
      {/* Outside the menu, which closes as soon as "Log out" is clicked */}
      <LogOutDialog ref={leaving} />
    </div>
  );
}

/** Settings, marked when you're on that page. */
function SettingsItem({ onPick }: { onPick: () => void }) {
  const active = usePathname() === "/settings";
  return (
    <Link
      href="/settings"
      role="menuitem"
      onClick={onPick}
      aria-current={active ? "page" : undefined}
      className={cn(ITEM, active && "text-brand-ink font-semibold")}
    >
      <Settings className="size-[15px]" />
      Settings
    </Link>
  );
}
