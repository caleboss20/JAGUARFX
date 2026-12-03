"use client";
import { SiteThemeToggle } from "@/components/theme/theme-toggle";
/**
 * Hamburger menu for the marketing navbar, shown below the `lg` breakpoint
 * (that's where the inline nav links are hidden).
 *
 * Client Component because it holds open/closed state. The rest of the
 * navbar stays a Server Component.
 */
import { useState } from "react";
import Link from "next/link";
import { Menu, X } from "lucide-react";
import { marketingNav } from "@/config/site";
import { ButtonLink } from "@/components/ui/button";

export function MobileMenu() {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);

  return (
    <div className="lg:hidden">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls="mobile-menu"
        aria-label={open ? "Close menu" : "Open menu"}
        className="text-foreground hover:bg-foreground/10 grid size-10 place-items-center rounded-full"
      >
        {open ? <X className="size-5" /> : <Menu className="size-5" />}
      </button>

      {open && (
        // Full-width panel directly under the navbar (64px; 80px from lg, where this menu is hidden anyway).
        <div
          id="mobile-menu"
          className="bg-background border-border absolute inset-x-0 top-16 border-b px-4 pt-2 pb-6 md:px-6"
        >
          <nav className="flex flex-col">
            {marketingNav.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={close}
                className="text-foreground border-border border-b py-4 text-base font-medium"
              >
                {item.label}
              </Link>
            ))}
          </nav>
          <div className="mt-5 flex items-center justify-between">
            <span className="text-muted text-sm">Light or dark</span>
            <SiteThemeToggle />
          </div>
          <div className="mt-6 flex flex-col gap-3">
            <ButtonLink
              href="/login"
              variant="secondary"
              onClick={close}
              className="h-11 rounded-full"
            >
              Log in
            </ButtonLink>
            <ButtonLink href="/trade" onClick={close} className="h-11 rounded-full">
              Start paper trading
            </ButtonLink>
          </div>
        </div>
      )}
    </div>
  );
}
