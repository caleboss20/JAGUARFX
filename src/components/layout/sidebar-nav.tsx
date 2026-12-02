"use client";
/**
 * Client Component because it reads the current URL (`usePathname`) to
 * highlight the active link. It's tiny, so the JS cost is negligible,
 * while the surrounding sidebar stays a Server Component.
 */
import Link from "next/link";
import { usePathname } from "next/navigation";
import { platformNav } from "@/config/site";
import { cn } from "@/lib/utils";

export function SidebarNav() {
  const pathname = usePathname();

  return (
    <nav className="flex flex-col gap-1">
      {platformNav.map((item) => {
        const isActive = pathname.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={isActive ? "page" : undefined}
            className={cn(
              "rounded-md px-3 py-2 text-sm transition-colors",
              isActive
                ? "bg-surface-raised text-foreground"
                : "text-muted hover:bg-surface hover:text-foreground",
            )}
          >
            {/* Small brand-colored marker for the active page */}
            <span
              className={cn(
                "mr-2 inline-block size-1.5 rounded-full",
                isActive ? "bg-brand" : "bg-transparent",
              )}
            />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
