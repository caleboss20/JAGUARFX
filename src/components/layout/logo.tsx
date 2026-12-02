import Link from "next/link";
import { siteConfig } from "@/config/site";
import { cn } from "@/lib/utils";

/**
 * Temporary text wordmark. Swap the <span>s for an <Image> once the
 * real Jaguar logo is designed; every page picks it up automatically.
 */
export function Logo({ className }: { className?: string }) {
  return (
    <Link
      href="/"
      className={cn("flex items-center gap-2 font-semibold tracking-tight", className)}
    >
      <span aria-hidden className="bg-brand size-2.5 rounded-sm" />
      <span className="text-lg uppercase">{siteConfig.name}</span>
    </Link>
  );
}
