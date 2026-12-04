/**
 * Small building blocks shared by the homepage sections: the section heading
 * (big, with some words in grey, EquityEdge-style), the dark card, and the
 * framed product screenshot.
 */
import Image from "next/image";
import { cn } from "@/lib/utils";
import { HoverArt, HoverCard, HoverLight } from "./hover-card";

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

/**
 * Card with no top edge: the background starts clear and fills in toward
 * the bottom, so it melts into the page instead of sitting in a box.
 * Pair with <Rise> to let a 3D object stand up out of it.
 */
export function SoftCard({
  className,
  children,
}: {
  className?: string;
  children?: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        "from-surface/0 via-surface to-surface relative isolate rounded-3xl bg-gradient-to-b via-45%",
        className,
      )}
    >
      {children}
    </div>
  );
}

/**
 * A soft card with a 3D object rising out of its top. The object sits in the
 * space above the card (`pt-*`), so it is never cropped by the card.
 * Hover (Motion springs): the card leans toward the mouse, the object floats
 * in front of it, a soft light follows the cursor.
 */
export function Rise({
  art,
  artClass,
  className,
  cardClass,
  children,
}: {
  /** File in public/home/3d, without ".webp". */
  art: string;
  artClass?: string;
  className?: string;
  cardClass?: string;
  children: React.ReactNode;
}) {
  const [w, h] = ART_SIZE[art] ?? [640, 640];
  return (
    // rise-in (CSS, glide in on scroll) sits on its own layer so it never
    // fights the hover's transform.
    <div className={cn("rise-in relative h-full", className)}>
      <HoverCard className="relative flex h-full flex-col pt-20">
        <HoverArt
          className={cn(
            "pointer-events-none absolute top-0 right-6 z-10 h-[180px] md:h-[200px]",
            artClass,
          )}
          depth={16}
        >
          <div
            className="art-float h-full"
            style={{ animationDelay: `${-(art.length % 6) * 0.9}s` }}
          >
            <Image
              src={`/home/3d/${art}.webp`}
              alt=""
              width={w}
              height={h}
              sizes="260px"
              className="h-full w-auto"
            />
          </div>
        </HoverArt>
        <SoftCard className={cn("flex h-[320px] flex-col justify-end p-8", cardClass)}>
          <HoverLight />
          {children}
        </SoftCard>
      </HoverCard>
    </div>
  );
}

/** Pixel sizes of the 3D renders (so next/image keeps the right shape). */
const ART_SIZE: Record<string, [number, number]> = {
  accounts: [640, 531],
  bell: [508, 604],
  book: [449, 640],
  candles: [627, 640],
  globe: [563, 420],
  shield: [519, 640],
  target: [640, 565],
  paper: [520, 640],
  plan: [434, 640],
  license: [367, 640],
  levelCub: [520, 560],
  levelWild: [505, 560],
  levelApex: [560, 556],
  forSprout: [413, 640],
  forComeback: [572, 581],
  forTrophy: [623, 628],
};

/** Dark rounded card with a soft amber glow along the bottom. */
export function Card({
  className,
  glow = false,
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
  width = 2000,
  height = 1250,
  sizes = "(min-width: 1440px) 1300px, 92vw",
}: {
  src: string;
  alt: string;
  priority?: boolean;
  className?: string;
  width?: number;
  height?: number;
  sizes?: string;
}) {
  return (
    <div
      className={cn(
        "border-foreground/[0.08] bg-surface overflow-hidden rounded-2xl border md:rounded-3xl",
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
        width={width}
        height={height}
        sizes={sizes}
        preload={priority}
        className="block h-auto w-full [.light_&]:hidden"
      />
      <Image
        src={src.replace(/\.webp$/, "-light.webp")}
        alt={alt}
        width={width}
        height={height}
        sizes={sizes}
        className="hidden h-auto w-full [.light_&]:block"
      />
    </div>
  );
}
