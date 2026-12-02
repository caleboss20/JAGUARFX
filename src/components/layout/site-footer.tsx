/**
 * Footer for the public (marketing) pages.
 *
 *   ┌ live price ticker (scrolling) ─────────────────────────────┐
 *   │ brand + pitch + CTA      Product   Platform   Learn         │
 *   │ disclaimer · © · theme toggle                               │
 *   └ giant "jaguar" wordmark, cropped by the bottom edge ───────┘
 *
 * Links come from siteConfig where possible, so they never drift from the
 * navbar. Every link points at a page or section that exists. The risk
 * disclaimer is required copy for a trading product: keep it.
 */
import Link from "next/link";
import { ArrowRight, ShieldCheck } from "lucide-react";
import { Container } from "@/components/layout/container";
import { Logo } from "@/components/layout/logo";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { ButtonLink } from "@/components/ui/button";
import { marketingNav, platformNav, siteConfig } from "@/config/site";
import { FooterTicker } from "@/features/market/components/footer-ticker";

const COLUMNS = [
  { title: "Product", links: marketingNav.map(({ label, href }) => ({ label, href })) },
  { title: "Platform", links: platformNav.map(({ label, href }) => ({ label, href })) },
  {
    title: "Learn",
    links: [
      { label: "Trading License", href: "/#license" },
      { label: "Guardrails", href: "/#features" },
      { label: "Prop Challenge", href: "/#features" },
      { label: "Paper trading", href: "/#pricing" },
    ],
  },
];

export function SiteFooter() {
  return (
    <footer className="border-border bg-surface relative overflow-hidden border-t">
      {/* ---- Live prices ---- */}
      <div className="border-border border-b">
        <FooterTicker />
      </div>

      <Container className="pt-14">
        <div className="grid gap-12 lg:grid-cols-[1.4fr_2fr]">
          {/* ---- Brand + pitch ---- */}
          <div>
            <Logo />
            <p className="text-muted mt-5 max-w-sm leading-relaxed">{siteConfig.description}</p>
            <p className="text-muted mt-5 flex items-center gap-2 text-sm">
              <ShieldCheck className="text-profit size-4" />
              $0 of your real money at risk while you practise
            </p>
            <ButtonLink href="/trade" className="mt-7 h-11 rounded-full px-6">
              Start paper trading
              <ArrowRight className="size-4" />
            </ButtonLink>
          </div>

          {/* ---- Link columns ---- */}
          <div className="grid grid-cols-2 gap-8 sm:grid-cols-3">
            {COLUMNS.map((col) => (
              <nav key={col.title} aria-label={col.title}>
                <p className="text-sm font-semibold">{col.title}</p>
                <ul className="mt-3">
                  {col.links.map((link) => (
                    <li key={link.label}>
                      <Link
                        href={link.href}
                        className="text-muted hover:text-foreground flex min-h-11 items-center text-sm transition-colors md:min-h-9"
                      >
                        {link.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </nav>
            ))}
          </div>
        </div>

        {/* ---- Legal + theme ---- */}
        <div className="border-border mt-14 flex flex-col gap-6 border-t pt-8 md:flex-row md:items-start md:justify-between">
          <div className="text-muted max-w-3xl space-y-2 text-xs leading-relaxed">
            <p>
              Jaguar is an educational and analytical tool, not a broker. We never hold your money,
              and nothing on this site is financial advice. Trading involves significant risk of
              loss.
            </p>
            <p>
              {/* No year: `new Date()` in a prerendered component is flagged under Cache Components */}
              © {siteConfig.name}. Market data from Binance.{" "}
              {/* Required attribution for TradingView Lightweight Charts (see trade-chart.tsx). */}
              <a
                href="https://www.tradingview.com/"
                target="_blank"
                rel="noopener noreferrer"
                className="hover:text-foreground underline-offset-2 hover:underline"
              >
                Charts by TradingView
              </a>
              .
            </p>
          </div>
          <div className="text-muted flex items-center gap-2 text-sm">
            Theme
            <ThemeToggle className="border-border border" />
          </div>
        </div>
      </Container>

      {/* ---- Giant wordmark, cropped by the bottom edge ---- */}
      <p
        aria-hidden
        className="font-display text-foreground/[0.06] pointer-events-none mt-6 -mb-[0.22em] text-center text-[26vw] leading-none font-semibold tracking-[-0.06em] select-none"
      >
        {siteConfig.name.toLowerCase()}
      </p>
    </footer>
  );
}
