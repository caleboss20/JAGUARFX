/**
 * The page container: ONE definition of the site's max width and side padding.
 *
 * Every horizontal band (navbar, sections, footer) uses it, so their content
 * starts on exactly the same left edge and ends on the same right edge.
 * Change the spacing here and the whole site follows.
 *
 *   phones 16px · tablets 24px · desktop 40px side padding, max 1440px wide
 */
import { cn } from "@/lib/utils";

export const containerClass = "mx-auto w-full max-w-[1440px] px-4 md:px-6 lg:px-10";

export function Container({
  as: Tag = "div",
  className,
  children,
}: {
  as?: "div" | "section" | "header" | "footer" | "nav";
  className?: string;
  children: React.ReactNode;
}) {
  return <Tag className={cn(containerClass, className)}>{children}</Tag>;
}
