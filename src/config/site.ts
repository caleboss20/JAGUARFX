/**
 * Site-wide constants.
 *
 * Keeping brand copy and navigation in ONE place means the navbar, sidebar,
 * metadata and footer can never drift out of sync.
 */
import {
  ChartCandlestick,
  LayoutDashboard,
  Newspaper,
  NotebookPen,
  StickyNote,
  Target,
  FlaskConical,
  Eye,
  LifeBuoy,
  ChartColumn,
  Landmark,
  ScanFace,
  Upload,
  Trophy,
} from "lucide-react";

export const siteConfig = {
  name: "Jaguar",
  tagline: "Wait like a jaguar. Trade like one.",
  description:
    "The disciplined trading platform: paper trade with guardrails, journal every trade, and earn your license before you risk real money.",
  url: "https://jaguarfx.com", // TODO: confirm once the domain is registered
} as const;

/** Links shown in the public (marketing) navbar. */
export const marketingNav = [
  { label: "Platform", href: "/#platform" },
  { label: "Mentors", href: "/#mentors" },
  { label: "Challenges", href: "/#challenges" },
  { label: "How it works", href: "/#how" },
  { label: "Plans", href: "/#plans" },
  { label: "Pricing", href: "/#pricing" },
  { label: "FAQ", href: "/#faq" },
] as const;

/**
 * Links shown in the logged-in platform: the sidebar on desktop and the
 * bottom tab bar on mobile. Phones get a notice instead of the platform, so the 5-item phone limit no longer applies.
 */
/**
 * The plan section's name, in ONE place: change it here and the sidebar, page
 * title and Trade screen panel all follow. (Final name still to be chosen.)
 */
export const PLAN_SECTION = "Strategy";

export const platformNav = [
  { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { label: "Trade", href: "/trade", icon: ChartCandlestick },
  { label: "Challenges", href: "/challenges", icon: Trophy },
  { label: "Backtesting", href: "/backtest", icon: FlaskConical },
  { label: "Hunt", href: "/hunt", icon: Eye },
  { label: PLAN_SECTION, href: "/plan", icon: Target },
  { label: "Journal", href: "/journal", icon: NotebookPen },
  { label: "Notes", href: "/notes", icon: StickyNote },
  { label: "News", href: "/news", icon: Newspaper },
] as const;

/** Extras: folded into one line in the sidebar (the arrow opens them). */
export const extrasNav = [
  { label: "Reports", href: "/reports", icon: ChartColumn },
  { label: "Mirror", href: "/mirror", icon: ScanFace },
  { label: "Guide", href: "/guide", icon: LifeBuoy },
] as const;

/**
 * Broker journal: the trades you made at your broker, imported from MetaTrader, cTrader or
 * TradingView, in its own section so it never mixes with practice.
 * `exact`: only this page lights up (not its sub-pages).
 */
export const realNav = [
  { label: "Overview", href: "/real", icon: Landmark, exact: true },
  { label: "Trades", href: "/real/journal", icon: NotebookPen },
  { label: "Reports", href: "/real/reports", icon: ChartColumn },
  { label: "Mirror", href: "/real/mirror", icon: ScanFace },
  { label: "Import", href: "/real/import", icon: Upload },
] as const;
