"use client";
/**
 * Navigation for the trading platform, in two responsive forms:
 *   - <SidebarNav />   desktop/tablet (md and up): vertical list in the sidebar
 *   - <MobileTabBar /> phones (below md): fixed bottom tab bar, like most trading
 *                      apps, because it's reachable with one thumb
 *
 * Client Components because they read the current URL to highlight the active item.
 * Both read from the same `platformNav` config, so they can never get out of sync.
 */
import { ChevronRight, FlaskConical, Landmark, Sparkles, Users } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { extrasNav, platformNav, realNav } from "@/config/site";
import { cn } from "@/lib/utils";
import { CLASSES_READY } from "@/features/classes/shared/rules/class-rules";
import { useClasses } from "@/features/classes/mentor/use-classes";
import { IN_A_CLASS_KEY } from "@/features/classes/student/use-joined";
import { useLocalPref } from "@/features/trade/use-local-pref";
import { EMPTY_REVIEW, reviewProgress, useReviews } from "@/features/journal/journal-store";
import { useAccounts, usePaperAccount } from "@/features/trade/paper-engine";

/** Closed trades whose review isn't finished yet (the Journal badge). */
function useTradesToReview() {
  const { closed } = usePaperAccount();
  const reviews = useReviews();
  const { list, active } = useAccounts();
  // Practice only: imported broker trades have their own section.
  if (list.find((a) => a.id === active)?.imported) return 0;
  return closed.filter((t) => {
    const { done, total } = reviewProgress(reviews[t.id] ?? EMPTY_REVIEW);
    return done < total;
  }).length;
}

/** True when the current URL is this item's page, or a sub-page of it (/journal/123). */
function useIsActive() {
  const pathname = usePathname();
  return (href: string) => pathname === href || pathname.startsWith(`${href}/`);
}

/**
 * Class: under Extras until you teach one or join one, then in the main list below
 * Challenges, so it takes no room from people who use neither. Students joined a
 * class too: before 19 Dec 2026 only mentors got it in the main list.
 */
const CLASS_ITEM = { label: "Class", href: "/class", icon: Users };
function useNavWithClass() {
  const { classes } = useClasses();
  const [inAClass] = useLocalPref<boolean>(IN_A_CLASS_KEY, false);
  if (!CLASSES_READY) return { main: platformNav, extras: extrasNav };
  if (classes.length === 0 && !inAClass)
    return { main: platformNav, extras: [CLASS_ITEM, ...extrasNav] };
  const main = platformNav.flatMap((x) => (x.href === "/challenges" ? [x, CLASS_ITEM] : [x]));
  return { main, extras: extrasNav };
}

export function SidebarNav() {
  const { main, extras } = useNavWithClass();
  const isActive = useIsActive();
  const toReview = useTradesToReview();
  const onExtra = extras.some((x) => isActive(x.href));
  // Folded by default; open while you're on one of its pages, or once you open it.
  const [extrasOpen, setExtrasOpen] = useState<boolean | null>(null);
  const extrasShown = extrasOpen ?? onExtra;

  return (
    <nav className="flex flex-col gap-1">
      {main.map(({ label, href, icon: Icon }) => {
        const active = isActive(href);
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            title={label}
            className={cn(
              "sidebar-collapsed:justify-center sidebar-collapsed:px-0 flex h-8 items-center gap-2.5 rounded-md px-2.5 text-[12.5px] transition-colors",
              active
                ? "bg-brand/15 text-brand-ink font-semibold"
                : "text-muted hover:bg-foreground/[0.04] hover:text-foreground",
            )}
          >
            <Icon className="size-[15px] shrink-0" />
            {/* Collapsed sidebar: label stays for screen readers, `title` shows it on hover */}
            <span className="sidebar-collapsed:sr-only">{label}</span>
            {href === "/journal" && toReview > 0 && (
              <span
                title={`${toReview} trade${toReview > 1 ? "s" : ""} to review`}
                className="bg-brand text-brand-foreground sidebar-collapsed:hidden ml-auto grid h-4 min-w-4 place-items-center rounded-full px-1 text-[10px] font-semibold"
              >
                {toReview}
              </span>
            )}
          </Link>
        );
      })}
      {/* Extras: Reports, Mirror, Guide, folded into one line */}
      <button
        type="button"
        onClick={() => setExtrasOpen(!extrasShown)}
        aria-expanded={extrasShown}
        title="Extras"
        className={cn(
          "sidebar-collapsed:justify-center sidebar-collapsed:px-0 flex h-8 items-center gap-2.5 rounded-md px-2.5 text-[12.5px] transition-colors",
          onExtra && !extrasShown
            ? "bg-brand/15 text-brand-ink font-semibold"
            : "text-muted hover:bg-foreground/[0.04] hover:text-foreground",
        )}
      >
        <Sparkles className="size-[15px] shrink-0" aria-hidden />
        <span className="sidebar-collapsed:sr-only">Extras</span>
        <ChevronRight
          className={cn(
            "sidebar-collapsed:hidden ml-auto size-3.5 transition-transform",
            extrasShown && "rotate-90",
          )}
          aria-hidden
        />
      </button>
      {extrasShown && (
        <div className="border-border sidebar-collapsed:ml-0 sidebar-collapsed:border-0 sidebar-collapsed:pl-0 ml-[17px] flex flex-col gap-1 border-l pl-2">
          {extras.map(({ label, href, icon: Icon }) => {
            const active = isActive(href);
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                title={label}
                className={cn(
                  "sidebar-collapsed:justify-center sidebar-collapsed:px-0 flex h-8 items-center gap-2.5 rounded-md px-2.5 text-[12.5px] transition-colors",
                  active
                    ? "bg-brand/15 text-brand-ink font-semibold"
                    : "text-muted hover:bg-foreground/[0.04] hover:text-foreground",
                )}
              >
                <Icon className="size-[15px] shrink-0" />
                <span className="sidebar-collapsed:sr-only">{label}</span>
              </Link>
            );
          })}
        </div>
      )}
      {/* Coming next: each gets its own page. */}
      {SOON.map(({ label, hint, icon: Icon }) => (
        <span
          key={label}
          title={`${label}: ${hint} (coming soon)`}
          className="text-muted/60 sidebar-collapsed:justify-center sidebar-collapsed:px-0 flex h-8 cursor-default items-center gap-2.5 rounded-md px-2.5 text-[12.5px]"
        >
          <Icon className="size-[15px] shrink-0" />
          <span className="sidebar-collapsed:sr-only">{label}</span>
          <span className="bg-foreground/5 sidebar-collapsed:hidden ml-auto rounded px-1.5 text-[9.5px] font-semibold tracking-wide uppercase">
            Soon
          </span>
        </span>
      ))}
    </nav>
  );
}

/**
 * Broker journal (history imported from your broker): one line just above your
 * account at the bottom of the sidebar. The arrow folds out its pages; it's
 * open while you're on one of them.
 */
export function RealTradingNav() {
  const isActive = useIsActive();
  const pathname = usePathname();
  const onReal = pathname === "/real" || pathname.startsWith("/real/");
  const [realOpen, setRealOpen] = useState<boolean | null>(null);
  const realShown = realOpen ?? onReal;
  return (
    <div className="mb-1.5">
      {/* Broker journal: history imported from your broker, its own section. Folded
          to one line until you open it (or you're on one of its pages). */}
      <div className="sidebar-collapsed:hidden">
        <button
          type="button"
          onClick={() => setRealOpen(!realShown)}
          aria-expanded={realShown}
          className={cn(
            "flex h-8 w-full items-center gap-2.5 rounded-md px-2.5 text-[12.5px] transition-colors",
            onReal && !realShown
              ? "bg-brand/15 text-brand-ink font-semibold"
              : "text-muted hover:bg-foreground/[0.04] hover:text-foreground",
          )}
        >
          <Landmark className="size-[15px] shrink-0" aria-hidden />
          <span className="font-medium">Broker journal</span>
          <ChevronRight
            className={cn("ml-auto size-3.5 transition-transform", realShown && "rotate-90")}
            aria-hidden
          />
        </button>
        {realShown && (
          <div className="border-border mt-1 ml-[17px] flex flex-col gap-1 border-l pl-2">
            {realNav.map((item) => {
              const { label, href, icon: Icon } = item;
              const active = "exact" in item ? pathname === href : isActive(href);
              return (
                <Link
                  key={href}
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex h-8 items-center gap-2.5 rounded-md px-2.5 text-[12.5px] transition-colors",
                    active
                      ? "bg-brand/15 text-brand-ink font-semibold"
                      : "text-muted hover:bg-foreground/[0.04] hover:text-foreground",
                  )}
                >
                  <Icon className="size-[15px] shrink-0" />
                  {label}
                </Link>
              );
            })}
          </div>
        )}
      </div>
      {/* Collapsed sidebar: one icon */}
      <Link
        href="/real"
        title="Broker journal"
        aria-current={onReal ? "page" : undefined}
        className={cn(
          "sidebar-collapsed:flex hidden h-8 items-center justify-center rounded-md",
          onReal ? "bg-brand/15 text-brand-ink" : "text-muted hover:bg-foreground/[0.04]",
        )}
      >
        <Landmark className="size-[15px]" />
        <span className="sr-only">Broker journal</span>
      </Link>
    </div>
  );
}

/** Pages on the way, shown greyed out with a "Soon" tag. */
const SOON: { label: string; hint: string; icon: typeof FlaskConical }[] = [];

export function MobileTabBar() {
  const isActive = useIsActive();

  return (
    <nav
      aria-label="Main"
      // pb-[env(safe-area-inset-bottom)] keeps tabs above the iPhone home indicator.
      className="border-border bg-surface/95 fixed inset-x-0 bottom-0 z-40 border-t pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
    >
      <ul className="grid grid-cols-4">
        {platformNav.map(({ label, href, icon: Icon }) => {
          const active = isActive(href);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                // h-16 = 64px tall: comfortably above the 44px minimum touch target.
                className={cn(
                  "flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-medium",
                  active ? "text-brand-ink" : "text-muted",
                )}
              >
                <Icon className="size-5" />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
