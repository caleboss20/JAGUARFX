import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

/**
 * Combine Tailwind class names safely.
 *
 * - `clsx` lets us pass conditionals: cn("px-2", isActive && "text-brand")
 * - `twMerge` resolves conflicts so the LAST class wins: cn("px-2", "px-4") -> "px-4"
 *
 * This is the standard pattern used by shadcn/ui and most modern React codebases.
 */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
