/**
 * Site-wide constants.
 *
 * Keeping brand copy and navigation in ONE place means the navbar, sidebar,
 * metadata and footer can never drift out of sync.
 */
import { ChartCandlestick, ChartLine, LayoutDashboard, NotebookPen } from "lucide-react";

export const siteConfig = {
  name: "Jaguar",
  tagline: "Wait like a jaguar. Trade like one.",
  description:
    "The disciplined trading platform: paper trade with guardrails, journal every trade, and earn your license before you risk real money.",
  url: "https://jaguarfx.com", // TODO: confirm once the domain is registered
} as const;

/** Links shown in the public (marketing) navbar. */
export const marketingNav = [
  { label: "Markets", href: "/#markets" },
  { label: "Features", href: "/#features" },
  { label: "Pricing", href: "/#pricing" },
] as const;

/**
 * Links shown in the logged-in platform: the sidebar on desktop and the
 * bottom tab bar on mobile. Keep this list to 5 items max so it fits a phone.
 */
export const platformNav = [
  { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { label: "Trade", href: "/trade", icon: ChartCandlestick },
  { label: "Journal", href: "/journal", icon: NotebookPen },
  { label: "Performance", href: "/performance", icon: ChartLine },
] as const;
