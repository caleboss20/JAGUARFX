/**
 * Footer for the public (marketing) pages.
 *
 * Links come from siteConfig so they never drift from the navbar.
 * The risk disclaimer is required copy for a trading product: keep it.
 */
import Link from "next/link";
import { Container } from "@/components/layout/container";
import { Logo } from "@/components/layout/logo";
import { marketingNav, platformNav, siteConfig } from "@/config/site";

export function SiteFooter() {
  const columns = [
    { title: "Product", links: marketingNav.map(({ label, href }) => ({ label, href })) },
    { title: "Platform", links: platformNav.map(({ label, href }) => ({ label, href })) },
  ];

  return (
    <footer className="border-border border-t pt-14 pb-[max(2.5rem,env(safe-area-inset-bottom))]">
      <Container>
        <div className="grid gap-10 md:grid-cols-[1.5fr_1fr_1fr]">
          <div>
            <Logo />
            <p className="text-muted mt-4 max-w-xs text-sm leading-relaxed">{siteConfig.tagline}</p>
          </div>
          {columns.map((col) => (
            <nav key={col.title} aria-label={col.title}>
              <p className="text-sm font-semibold">{col.title}</p>
              <ul className="mt-2">
                {col.links.map((link) => (
                  <li key={link.href}>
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

        <div className="border-border text-muted mt-12 space-y-3 border-t pt-8 text-xs leading-relaxed">
          <p>
            Jaguar is an educational and analytical tool, not a broker. We never hold your money,
            and nothing on this site is financial advice. Trading involves significant risk of loss.
          </p>
          <p>
            {/* No year: `new Date()` in a prerendered component is flagged under Cache Components */}
            © {siteConfig.name}. Market data from Binance.
          </p>
        </div>
      </Container>
    </footer>
  );
}
