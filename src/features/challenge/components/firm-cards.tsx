"use client";
/**
 * The two big cards at the top of Challenges, one per firm, styled like the
 * firms' own promo cards: Equity Edge in its green, FTMO in its blue, real
 * traders in a photo carousel on each.
 *
 * The carousel follows what the best ones do (Apple, Airbnb): photos
 * cross-fade on their own every few seconds; the arrow, dots, a swipe and
 * the arrow keys move
 * them by hand; it pauses while the pointer or keyboard focus is on the card
 * (keyboard) and while the tab is hidden; with "reduce motion" on it still
 * changes, slower and without the fade.
 * The two cards are out of step, so they don't change at the same moment.
 *
 * Photos: Unsplash, free licence (unsplash.com/license: free to use, also
 * commercially, no permission or credit needed), loaded from Unsplash's own
 * image CDN, which sizes and compresses them.
 *   - A phone showing a candlestick chart, by Adam Śmigielski (K5mPtONmpHM)
 *   - Hands on a tablet with a trading chart; a hand on a phone with quotes
 *   - Woman at her laptop (f7z1w-_7Ds0); a trader at his desk; a lit-up
 *     trading desk
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowRight, ChevronRight, ShieldCheck, Trophy } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import type { FirmId } from "../rules";
import { FIRM_BG } from "../firm-style";

export { FIRM_BG };

const PHOTO = (id: string, w: number) =>
  `https://images.unsplash.com/${id}?w=${w}&q=75&auto=format&fit=crop`;

/** How long each photo stays, and how far the second card is behind the first. */
const EVERY_MS = 5_000;
const OFFSET_MS = 2_500;

/** A real photo, or Jaguar's own trade screen during that firm's challenge ("screen"). */
type Photo = { id: string; alt: string; focus: string };

/** Marks the slide that shows Jaguar's challenge screen instead of a photo. */
const SCREEN: Photo = { id: "screen", alt: "", focus: "" };

const CARDS: {
  firm: FirmId;
  eyebrow: string;
  icon: typeof Trophy;
  title: string;
  text: string;
  cta: string;
  photos: Photo[];
}[] = [
  {
    firm: "equity-edge",
    eyebrow: "Equity Edge",
    icon: Trophy,
    title: "Every Equity Edge challenge, rule for rule.",
    text: "2-Step and 1-Step, Legacy, Swift and Flagship: the firm's exact targets, limits and fees.",
    cta: "Practise Equity Edge",
    photos: [
      {
        id: "photo-1645226880663-81561dcab0ae",
        alt: "A trader holding a phone with a candlestick chart, in front of a stock chart",
        focus: "object-[30%_50%]",
      },
      SCREEN,
      {
        id: "photo-1629339942248-45d4b10c8c2f",
        alt: "Hands on a tablet keyboard, a candlestick trading chart on the screen",
        focus: "object-[50%_50%]",
      },
      {
        id: "photo-1612178991541-b48cc8e92a4d",
        alt: "A hand pointing at a phone showing currency prices, charts behind it",
        focus: "object-[40%_50%]",
      },
    ],
  },
  {
    firm: "ftmo",
    eyebrow: "FTMO",
    icon: ShieldCheck,
    title: "Master FTMO's rules on practice money.",
    text: "2-Step, 1-Step and the new Instant account, down to midnight Prague time and the 30% best-day rule.",
    cta: "Practise FTMO",
    photos: [
      {
        id: "photo-1616769364512-1e50e8266907",
        alt: "A smiling trader in glasses at her laptop",
        focus: "object-[50%_30%]",
      },
      SCREEN,
      {
        id: "photo-1557186814-b29c2b31d57c",
        alt: "A trader at his desk with two screens",
        focus: "object-[65%_50%]",
      },
      {
        id: "photo-1748439435495-722cc1728b7e",
        alt: "A trading desk at night, screens lit up with charts",
        focus: "object-[50%_50%]",
      },
    ],
  },
];

/**
 * In the app: coloured cards, the button picks the firm. On the homepage
 * (`plain`): the same layout on a plain dark card, the button links to
 * Challenges, and `below` adds each firm's rules table under it.
 */
export function FirmCards({
  onPick,
  href,
  plain = false,
  below,
}: {
  onPick?: (firm: FirmId) => void;
  href?: string;
  plain?: boolean;
  below?: Partial<Record<FirmId, React.ReactNode>>;
}) {
  return (
    /* In the app the sidebar takes width, so two cards fit side by side later. */
    <div className={cn("grid gap-5", plain ? "lg:grid-cols-2" : "xl:grid-cols-2")}>
      {CARDS.map((c, i) => (
        <article
          key={c.firm}
          className={cn(
            "relative isolate flex flex-col overflow-hidden",
            plain
              ? "border-border bg-surface text-foreground rounded-3xl border"
              : cn("rounded-2xl text-white shadow-lg", FIRM_BG[c.firm]),
          )}
        >
          <div className={cn("relative flex", plain ? "sm:min-h-[340px]" : "min-h-[300px] flex-1")}>
            {/* Homepage on a phone: no photos, so the words get the full width. */}
            <div className={plain ? "hidden sm:contents" : "contents"}>
              <Carousel
                firm={c.firm}
                photos={c.photos}
                delay={i * OFFSET_MS}
                label={`${c.eyebrow} photos`}
              />
            </div>
            {!plain && (
              /* A soft shine across the top */
              <span
                aria-hidden
                className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-1/2 bg-gradient-to-b from-white/10 to-transparent"
              />
            )}
            <div
              className={cn(
                "relative z-10 flex flex-col",
                plain ? "max-w-full p-7 sm:max-w-[60%] sm:p-10" : "max-w-[60%] p-7 sm:p-8",
              )}
            >
              <p
                className={cn(
                  "flex items-center gap-2 font-semibold uppercase",
                  plain
                    ? "text-brand text-[14px] tracking-[0.1em]"
                    : "text-[12.5px] tracking-[0.08em] text-white/85",
                )}
              >
                {!plain && <c.icon className="size-4" />} {c.eyebrow}
              </p>
              <h3
                className={cn(
                  "mt-4 leading-[1.15] font-bold tracking-tight",
                  plain ? "text-[28px] sm:text-[34px]" : "text-[26px] sm:text-[30px]",
                )}
              >
                {c.title}
              </h3>
              <p
                className={cn(
                  "mt-3 mb-6",
                  plain
                    ? "text-muted text-[17px] leading-7"
                    : "text-[14.5px] leading-6 text-white/80",
                )}
              >
                {c.text}
              </p>
              {href ? (
                <Link
                  href={href}
                  className="bg-brand mt-auto flex h-12 w-fit items-center gap-2 rounded-xl px-6 text-[15px] font-semibold whitespace-nowrap text-white transition-transform hover:-translate-y-px"
                >
                  {c.cta} <ArrowRight className="size-4" />
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={() => onPick?.(c.firm)}
                  className="mt-auto flex h-11 w-fit items-center gap-2 rounded-lg bg-white px-5 text-[14px] font-semibold text-[#0b1220] shadow-sm transition-transform hover:-translate-y-px"
                >
                  {c.cta} <ArrowRight className="size-4" />
                </button>
              )}
            </div>
          </div>
          {below?.[c.firm] && (
            <div className="border-border border-t px-5 pt-2 pb-7 sm:px-10">{below[c.firm]}</div>
          )}
        </article>
      ))}
    </div>
  );
}

/** The photos on the right of a card: cross-fade on their own, or by hand. */
function Carousel({
  firm,
  photos,
  delay,
  label,
}: {
  firm: FirmId;
  photos: Photo[];
  delay: number;
  label: string;
}) {
  const [at, setAt] = useState(0);
  const [paused, setPaused] = useState(false);
  const [still, setStill] = useState(false);
  const touchX = useRef<number | null>(null);
  const n = photos.length;

  const go = useCallback((to: number) => setAt(((to % n) + n) % n), [n]);

  // "Reduce motion": slower, and no fade (the CSS drops it).
  useEffect(() => {
    const m = window.matchMedia("(prefers-reduced-motion: reduce)");
    const on = () => setStill(m.matches);
    on();
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);

  // Pause while the tab is hidden.
  useEffect(() => {
    const on = () => setPaused(document.hidden);
    document.addEventListener("visibilitychange", on);
    return () => document.removeEventListener("visibilitychange", on);
  }, []);

  // Move on its own. Restarts after every change, so a manual move gets a full turn.
  useEffect(() => {
    if (paused || n < 2) return;
    const every = still ? EVERY_MS * 1.6 : EVERY_MS;
    const t = window.setTimeout(() => setAt((a) => (a + 1) % n), at === 0 ? every + delay : every);
    return () => window.clearTimeout(t);
  }, [at, paused, still, n, delay]);

  return (
    <div
      role="region"
      aria-roledescription="carousel"
      aria-label={label}
      className="group/carousel absolute inset-y-0 right-0 z-0 w-[46%]"
      onPointerEnter={() => setPaused(true)}
      onPointerLeave={() => setPaused(false)}
      onFocus={(e) => e.target.matches(":focus-visible") && setPaused(true)}
      onBlur={() => setPaused(false)}
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft") go(at - 1);
        if (e.key === "ArrowRight") go(at + 1);
      }}
      onTouchStart={(e) => (touchX.current = e.touches[0].clientX)}
      onTouchEnd={(e) => {
        if (touchX.current == null) return;
        const dx = e.changedTouches[0].clientX - touchX.current;
        if (Math.abs(dx) > 40) go(dx < 0 ? at + 1 : at - 1);
        touchX.current = null;
      }}
    >
      {photos.map((p, i) =>
        p === SCREEN ? (
          <ChallengeScreen key={p.id} firm={firm} shown={i === at} />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element -- Unsplash's CDN already sizes it
          <img
            key={p.id}
            src={PHOTO(p.id, 700)}
            srcSet={`${PHOTO(p.id, 450)} 450w, ${PHOTO(p.id, 700)} 700w, ${PHOTO(p.id, 1000)} 1000w`}
            sizes="(min-width: 1024px) 22vw, 45vw"
            alt={p.alt}
            aria-hidden={i !== at}
            loading={i === 0 ? "eager" : "lazy"}
            className={cn(
              "absolute inset-0 h-full w-full [mask-image:linear-gradient(to_right,transparent,black_40%)] object-cover transition-opacity duration-700 ease-out motion-reduce:transition-none",
              p.focus,
              i === at ? "opacity-100" : "opacity-0",
            )}
          />
        ),
      )}

      {n > 1 && (
        <>
          <NextArrow onClick={() => go(at + 1)} />
          <div className="absolute inset-x-0 bottom-4 flex justify-center gap-1.5">
            {photos.map((p, i) => (
              <button
                key={p.id}
                type="button"
                onClick={() => go(i)}
                aria-label={`Photo ${i + 1} of ${n}`}
                aria-current={i === at}
                className="grid h-6 place-items-center px-0.5"
              >
                <span
                  className={cn(
                    "block h-1.5 rounded-full bg-white shadow-sm transition-all duration-300",
                    i === at ? "w-5 opacity-100" : "w-1.5 opacity-55 hover:opacity-85",
                  )}
                />
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

/** One arrow, on the right: the next photo (after the last, back to the first). */
function NextArrow({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Next photo"
      className={cn(
        "absolute top-1/2 right-3 grid size-10 -translate-y-1/2 place-items-center rounded-full bg-white/90 text-[#0b1220] shadow-md transition-opacity",
        "opacity-100 focus-visible:opacity-100 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover/carousel:opacity-100",
      )}
    >
      <ChevronRight className="size-5" />
    </button>
  );
}

/** Jaguar's trade screen during a challenge of this firm (real screenshots). */
const SCREENS: Record<FirmId, { src: string; alt: string }> = {
  "equity-edge": {
    src: "/images/challenges/trade-equity-edge.jpg",
    alt: "Jaguar's trade screen during an Equity Edge 2-Step Legacy challenge: target, trading days and loss limits above the chart",
  },
  ftmo: {
    src: "/images/challenges/trade-ftmo.jpg",
    alt: "Jaguar's trade screen during an FTMO 2-Step challenge: target, trading days and loss limits above the chart",
  },
};

/** The trade screen on a laptop: screen with its bezel, then the base. */
function ChallengeScreen({ firm, shown }: { firm: FirmId; shown: boolean }) {
  const d = SCREENS[firm];
  return (
    <figure
      aria-hidden={!shown}
      className={cn(
        "absolute inset-y-0 right-5 left-[4%] flex flex-col justify-center pb-6 transition-opacity duration-700 ease-out motion-reduce:transition-none",
        shown ? "opacity-100" : "opacity-0",
      )}
    >
      <div className="rounded-t-[12px] bg-[#0d1117] p-[2.5%] pb-[3%] shadow-2xl ring-1 ring-white/20">
        {/* eslint-disable-next-line @next/next/no-img-element -- small, already sized */}
        <img
          src={d.src}
          alt={d.alt}
          width={800}
          height={500}
          loading="lazy"
          className="block aspect-[16/10] w-full rounded-[3px] object-cover"
        />
      </div>
      <div className="relative -mx-[6%] h-3 rounded-b-[10px] bg-gradient-to-b from-[#e4e7ec] to-[#9ba3b0] shadow-lg">
        <span className="absolute top-0 left-1/2 h-1 w-[14%] -translate-x-1/2 rounded-b-md bg-[#8c94a1]" />
      </div>
    </figure>
  );
}
