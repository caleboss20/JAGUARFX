/**
 * Footer for the public (marketing) pages.
 *
 *   ┌ live price ticker (scrolling) ─────────────────────────────┐
 *   │ brand + pitch + CTA      Product   Platform   Learn         │
 *   │ disclaimer · ©                                              │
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
import { ButtonLink } from "@/components/ui/button";
import { marketingNav, platformNav, siteConfig } from "@/config/site";
import { FooterTicker } from "@/features/market/components/footer-ticker";
import { NewsletterForm } from "./newsletter-form";

const COLUMNS = [
  { title: "Product", links: marketingNav.map(({ label, href }) => ({ label, href })) },
  { title: "Platform", links: platformNav.map(({ label, href }) => ({ label, href })) },
  {
    title: "Learn",
    links: [
      { label: "How it works", href: "/#how" },
      { label: "Real broker rules", href: "/#rules" },
      { label: "Paper trading", href: "/#pricing" },
      { label: "FAQ", href: "/#faq" },
    ],
  },
];

/** The legal notices, in plain English. */
const LEGAL = [
  {
    title: "Risk warning",
    text: "Trading forex, crypto and gold involves a high risk of losing money, and leverage makes losses bigger as well as gains. Most people who trade with real money lose. Only ever trade money you can afford to lose.",
  },
  {
    title: "Practice only, not real trading",
    text: "Every trade on Jaguar is simulated with virtual money. No order is ever sent to a real market. Results on paper do not guarantee results with real money: real trading adds slippage, emotions and costs a simulation can't fully copy.",
  },
  {
    title: "Not a broker, not advice",
    text: "Jaguar is educational and analytical software. We are not a broker or an investment adviser, we never hold your money, and nothing on this site or in the app is a recommendation to buy or sell anything. Your trading decisions are yours alone.",
  },
  {
    title: "Market data",
    text: "Prices come from third parties (Binance and Kraken) and are shown as they are, with no promise that they are complete, exact or on time. Paper prices may differ slightly from your own broker's.",
  },
  {
    title: "Live trading",
    text: "Live trading is not available yet. When it arrives, your account and your money will stay with your own licensed broker; Jaguar will only help you follow your rules.",
  },
  {
    title: "Where Jaguar is available",
    text: "Jaguar is not meant for anyone in a country where using it would break local law. You are responsible for checking that trading, and using Jaguar, is allowed where you live.",
  },
] as const;

export function SiteFooter() {
  return (
    <footer className="border-foreground/[0.06] bg-surface relative overflow-hidden border-t">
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
            <ButtonLink href="/trade" className="mt-7 h-11 rounded-xl px-6 font-semibold">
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

        {/* ---- Newsletter ---- */}
        <div className="border-foreground/[0.06] mt-14 rounded-3xl border bg-[radial-gradient(ellipse_at_0%_100%,rgb(255_163_26/0.1),transparent_60%)] p-7 md:p-9">
          <div className="max-w-xl">
            <NewsletterForm />
          </div>
        </div>

        {/* ---- Legal ---- */}
        {/* Written for what Jaguar is: free practice software. Keep it true as features change
            (e.g. update "Live trading" once it launches). Plain words on purpose. */}
        <div className="border-border mt-14 border-t pt-8">
          <div className="text-muted grid gap-x-10 gap-y-5 text-xs leading-relaxed md:grid-cols-2">
            {LEGAL.map((l) => (
              <div key={l.title}>
                <p className="text-foreground/80 font-semibold">{l.title}</p>
                <p className="mt-1.5">{l.text}</p>
              </div>
            ))}
          </div>
          <div className="text-muted mt-8 text-xs leading-relaxed">
            <p>
              {/* No year: `new Date()` in a prerendered component is flagged under Cache Components */}
              © {siteConfig.name}. Market data from Binance and Kraken.{" "}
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
