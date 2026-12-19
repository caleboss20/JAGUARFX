/**
 * Public navbar (homepage), laid out like the big prop-firm sites:
 *
 *   [Logo]        [ Platform  Mentors  Plans  Pricing  FAQ ]        [Log in] [Start free]
 *
 * - The links sit together in one dark rounded "pill" in the middle.
 * - Fixed to the top: transparent over the hero, a blurred black bar after
 *   scrolling (<HeaderShell />).
 * - Phones and tablets: logo + "Start free" + the hamburger menu.
 *
 * Server Component: only <HeaderShell /> and <MobileMenu /> ship JavaScript.
 * Pages using this layout start underneath it: the first section adds top padding.
 */
import Link from "next/link";
import { marketingNav } from "@/config/site";
import { ButtonLink } from "@/components/ui/button";
import { Container } from "./container";
import { HeaderShell } from "./header-shell";
import { Logo } from "./logo";
import { MobileMenu } from "./mobile-menu";
import { SiteThemeToggle } from "@/components/theme/theme-toggle";

export function SiteHeader() {
  return (
    <HeaderShell>
      <Container className="relative flex h-16 items-center gap-3 lg:h-20">
        <Logo className="mr-auto lg:mr-0 lg:flex-1" />

        <nav
          aria-label="Main"
          className="border-foreground/[0.06] bg-foreground/[0.04] hidden items-center gap-1 rounded-2xl border p-1.5 backdrop-blur lg:flex"
        >
          {marketingNav.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="text-muted hover:text-foreground hover:bg-foreground/[0.06] rounded-xl px-2.5 py-2 text-[14px] whitespace-nowrap transition-colors xl:px-4 xl:text-[15px]"
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center justify-end gap-2 lg:flex-1">
          <SiteThemeToggle className="hidden md:grid" />
          <Link
            href="/login"
            className="text-foreground border-foreground/[0.06] bg-foreground/[0.06] hover:bg-foreground/[0.1] hidden h-11 items-center rounded-xl border px-4 text-[15px] font-semibold whitespace-nowrap transition-colors md:inline-flex xl:px-5"
          >
            Log in
          </Link>
          <ButtonLink
            href="/signup"
            className="h-10 rounded-xl px-4 text-[15px] font-semibold md:h-11 md:px-5"
          >
            Start free
          </ButtonLink>
          <MobileMenu />
        </div>
      </Container>
    </HeaderShell>
  );
}
