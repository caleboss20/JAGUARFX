import Link from "next/link";
import { marketingNav } from "@/config/site";
import { ButtonLink } from "@/components/ui/button";
import { Logo } from "./logo";

/** Public navbar for the marketing pages. Server Component: no interactivity needed yet. */
export function SiteHeader() {
  return (
    <header className="border-border bg-background/80 sticky top-0 z-40 border-b backdrop-blur">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-4">
        <div className="flex items-center gap-8">
          <Logo />
          <nav className="text-muted hidden gap-6 text-sm md:flex">
            {marketingNav.map((item) => (
              <Link key={item.href} href={item.href} className="hover:text-foreground">
                {item.label}
              </Link>
            ))}
          </nav>
        </div>
        <div className="flex items-center gap-2">
          {/* Hidden on very small screens so the main CTA always fits */}
          <ButtonLink href="/dashboard" variant="ghost" className="hidden sm:inline-flex">
            Log in
          </ButtonLink>
          <ButtonLink href="/dashboard">Start paper trading</ButtonLink>
        </div>
      </div>
    </header>
  );
}
