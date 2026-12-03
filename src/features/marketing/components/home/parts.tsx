/**
 * Small building blocks shared by the homepage sections: the section heading
 * (big, with some words in grey, EquityEdge-style), the dark card, and the
 * framed product screenshot.
 */
import Image from "next/image";
import { cn } from "@/lib/utils";

/** Section heading. Wrap the words to grey out in <span className="dim">. */
export function SectionHeading({
  children,
  intro,
  className,
  align = "center",
}: {
  children: React.ReactNode;
  intro?: React.ReactNode;
  className?: string;
  align?: "center" | "left";
}) {
  return (
    <div className={cn(align === "center" && "mx-auto text-center", "max-w-3xl", className)}>
      <h2 className="text-[clamp(2.1rem,5vw,3.6rem)] leading-[1.05] font-semibold tracking-[-0.025em] text-balance">
        {children}
      </h2>
      {intro && (
        <p className="text-muted mt-5 text-[17px] leading-relaxed text-pretty md:text-lg">
          {intro}
        </p>
      )}
    </div>
  );
}

/** Dark rounded card with a soft amber glow along the bottom. */
export function Card({
  className,
  glow = true,
  children,
}: {
  className?: string;
  glow?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        "border-foreground/[0.06] bg-surface relative isolate overflow-hidden rounded-3xl border",
        className,
      )}
    >
      {glow && (
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 bottom-0 -z-10 h-2/3 bg-[radial-gradient(ellipse_at_50%_120%,rgb(255_163_26/0.13),transparent_70%)]"
        />
      )}
      {children}
    </div>
  );
}

/**
 * A real screenshot of the app in a frame with a top "window" bar. Each picture
 * has a dark and a light version, shown to match the site's theme.
 */
export function Screenshot({
  src,
  alt,
  priority,
  className,
}: {
  src: string;
  alt: string;
  priority?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "border-foreground/[0.08] bg-surface overflow-hidden rounded-2xl border shadow-[0_40px_120px_-30px_rgb(0_0_0/0.9)] md:rounded-3xl",
        className,
      )}
    >
      <div className="border-foreground/[0.06] flex h-8 items-center gap-1.5 border-b px-4 md:h-9">
        <span className="bg-foreground/15 size-2.5 rounded-full" />
        <span className="bg-foreground/15 size-2.5 rounded-full" />
        <span className="bg-foreground/15 size-2.5 rounded-full" />
      </div>
      {/* Dark screenshot on the dark site, light screenshot (name-light.webp) on the light site */}
      <Image
        src={src}
        alt={alt}
        width={2000}
        height={1250}
        sizes="(min-width: 1440px) 1300px, 92vw"
        preload={priority}
        className="block h-auto w-full [.light_&]:hidden"
      />
      <Image
        src={src.replace(/\.webp$/, "-light.webp")}
        alt={alt}
        width={2000}
        height={1250}
        sizes="(min-width: 1440px) 1300px, 92vw"
        className="hidden h-auto w-full [.light_&]:block"
      />
    </div>
  );
}
