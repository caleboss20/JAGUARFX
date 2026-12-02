import Link from "next/link";
import { JaguarMark } from "@/components/brand/jaguar-mark";
import { siteConfig } from "@/config/site";
import { cn } from "@/lib/utils";

/**
 * Full logo: the hunter's-eye mark + the "jaguar" wordmark, linking home.
 *
 * The wordmark is lowercase in the display font (Outfit), the same font as the
 * homepage headline, so the brand reads as one voice. The visible text is
 * lowercase by design; the accessible name stays "Jaguar home".
 */
export function Logo({ className }: { className?: string }) {
  return (
    <Link
      href="/"
      aria-label={`${siteConfig.name} home`}
      className={cn("flex items-center gap-2", className)}
    >
      <JaguarMark className="size-8" />
      <span className="font-display text-foreground text-[1.65rem] leading-none font-semibold tracking-[-0.04em]">
        {siteConfig.name.toLowerCase()}
      </span>
    </Link>
  );
}
