/**
 * Public navbar for the marketing pages, modelled on TradingView's:
 *
 *   [Logo] [Search (Ctrl+K)] [Markets] [Features] [Pricing]   ...   [user] [Start paper trading]
 *
 * - 64px tall, fixed to the top, transparent over the hero, solid after scrolling
 *   (handled by <HeaderShell />).
 * - Rounded "pill" controls with a soft hover background.
 * - Phones: logo + search icon + user icon + hamburger menu.
 *
 * Server Component: only <HeaderShell />, <SymbolSearch /> and <MobileMenu />
 * ship JavaScript, because they're the only interactive parts.
 *
 * Because the header is `fixed`, pages using this layout start underneath it:
 * the first section must add `pt-16` (the hero already does).
 */
import Link from "next/link";
import { UserRound } from "lucide-react";
import { marketingNav } from "@/config/site";
import { ButtonLink } from "@/components/ui/button";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { SymbolSearch } from "@/features/search/components/symbol-search";
import { Container } from "./container";
import { HeaderShell } from "./header-shell";
import { Logo } from "./logo";
import { MobileMenu } from "./mobile-menu";

export function SiteHeader() {
  return (
    <HeaderShell>
      <Container className="relative flex h-16 items-center gap-3">
        <Logo className="mr-2 lg:mr-6" />

        {/* Search grows to fill the free space (up to a max width) on tablet and desktop */}
        <div className="md:max-w-md md:flex-1 xl:max-w-xl">
          <SymbolSearch />
        </div>

        <nav className="ml-2 hidden items-center lg:flex">
          {marketingNav.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="text-foreground hover:bg-foreground/10 rounded-full px-4 py-2 text-base font-medium transition-colors"
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-1 md:gap-2">
          <ThemeToggle />
          <Link
            href="/dashboard"
            aria-label="Log in"
            className="text-foreground hover:bg-foreground/10 grid size-10 place-items-center rounded-full transition-colors"
          >
            <UserRound className="size-5" />
          </Link>
          <ButtonLink href="/dashboard" className="hidden h-10 rounded-full px-5 md:inline-flex">
            Start paper trading
          </ButtonLink>
          <MobileMenu />
        </div>
      </Container>
    </HeaderShell>
  );
}
