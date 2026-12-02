/**
 * Site-wide constants.
 *
 * Keeping brand copy and navigation in ONE place means the navbar, sidebar,
 * metadata and footer can never drift out of sync.
 */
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

/** Links shown in the logged-in platform sidebar. */
export const platformNav = [
  { label: "Dashboard", href: "/dashboard" },
  { label: "Trade", href: "/trade" },
  { label: "Journal", href: "/journal" },
  { label: "Performance", href: "/performance" },
] as const;
