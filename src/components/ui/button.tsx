import Link from "next/link";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

/**
 * Button styles live in one map so every button in the app looks consistent.
 *  - primary:   the amber brand CTA. Use ONE per screen at most.
 *  - secondary: outlined, for everything else.
 *  - ghost:     text-only, for low-emphasis actions in toolbars/navs.
 */
const variants = {
  primary: "bg-brand text-brand-foreground hover:bg-brand/90",
  secondary: "border border-border bg-surface text-foreground hover:bg-surface-raised",
  ghost: "text-muted hover:text-foreground",
} as const;

const base =
  "inline-flex h-9 items-center justify-center gap-2 rounded-md px-4 text-sm font-medium whitespace-nowrap transition-colors " +
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:opacity-50";

type Variant = keyof typeof variants;

/** A regular <button>, for actions (submit, open modal, place order...). */
export function Button({
  variant = "primary",
  className,
  ...props
}: ComponentProps<"button"> & { variant?: Variant }) {
  return <button className={cn(base, variants[variant], className)} {...props} />;
}

/** Looks like a button but navigates. Uses next/link for client-side routing + prefetching. */
export function ButtonLink({
  variant = "primary",
  className,
  ...props
}: ComponentProps<typeof Link> & { variant?: Variant }) {
  return <Link className={cn(base, variants[variant], className)} {...props} />;
}
