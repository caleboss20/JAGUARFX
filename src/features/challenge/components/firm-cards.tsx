/**
 * The two big cards at the top of Challenges, one per firm, styled like the
 * firms' own promo cards: Equity Edge in its green, FTMO in its blue, a real
 * trader in the picture.
 *
 * Photos: Unsplash, free licence (unsplash.com/license: free to use, also
 * commercially, no permission or credit needed), loaded from Unsplash's own
 * image CDN, which sizes and compresses them.
 *   - A phone showing a candlestick chart, by Adam Śmigielski
 *     (unsplash.com/photos/K5mPtONmpHM)
 *   - Woman at her laptop (unsplash.com/photos/f7z1w-_7Ds0)
 */
import { ArrowRight, ShieldCheck, Trophy } from "lucide-react";
import { cn } from "@/lib/utils";
import type { FirmId } from "../rules";

/** Each firm's colour, with a shine: also used on the challenge cards. */
export const FIRM_BG: Record<FirmId, string> = {
  "equity-edge":
    "bg-[radial-gradient(120%_90%_at_0%_0%,#3ddc97_0%,transparent_45%),linear-gradient(135deg,#04331f_0%,#0a6b43_55%,#13a86b_100%)]",
  ftmo: "bg-[radial-gradient(120%_90%_at_0%_0%,#4d8dff_0%,transparent_45%),linear-gradient(135deg,#061a45_0%,#0b3fb0_55%,#1d6bff_100%)]",
};

const PHOTO = (id: string, w: number) =>
  `https://images.unsplash.com/${id}?w=${w}&q=75&auto=format&fit=crop`;

const CARDS: {
  firm: FirmId;
  eyebrow: string;
  icon: typeof Trophy;
  title: string;
  text: string;
  cta: string;
  photo: string;
  alt: string;
  /** Background: the firm's own colour, with a shine. */
  bg: string;
  focus: string;
}[] = [
  {
    firm: "equity-edge",
    eyebrow: "Equity Edge",
    icon: Trophy,
    title: "Pass the challenge here before you pay for it.",
    text: "2-Step and 1-Step, Legacy, Swift and Flagship: the firm's exact targets, limits and fees.",
    cta: "Practise Equity Edge",
    photo: "photo-1645226880663-81561dcab0ae",
    alt: "A trader holding a phone with a candlestick chart, in front of a stock chart",
    bg: "bg-[radial-gradient(120%_90%_at_0%_0%,#3ddc97_0%,transparent_45%),linear-gradient(135deg,#04331f_0%,#0a6b43_55%,#13a86b_100%)]",
    focus: "object-[30%_50%]",
  },
  {
    firm: "ftmo",
    eyebrow: "FTMO",
    icon: ShieldCheck,
    title: "Master FTMO's rules on practice money.",
    text: "2-Step, 1-Step and the new Instant account, down to midnight Prague time and the 30% best-day rule.",
    cta: "Practise FTMO",
    photo: "photo-1616769364512-1e50e8266907",
    alt: "A smiling trader in glasses at her laptop",
    bg: "bg-[radial-gradient(120%_90%_at_0%_0%,#4d8dff_0%,transparent_45%),linear-gradient(135deg,#061a45_0%,#0b3fb0_55%,#1d6bff_100%)]",
    focus: "object-[50%_30%]",
  },
];

export function FirmCards({ onPick }: { onPick: (firm: FirmId) => void }) {
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      {CARDS.map((c) => (
        <article
          key={c.firm}
          className={cn(
            "relative isolate flex min-h-[300px] overflow-hidden rounded-2xl text-white shadow-lg",
            c.bg,
          )}
        >
          {/* The photo, fading into the card's colour on its left edge */}
          {/* eslint-disable-next-line @next/next/no-img-element -- Unsplash's CDN already sizes it */}
          <img
            src={PHOTO(c.photo, 700)}
            srcSet={`${PHOTO(c.photo, 450)} 450w, ${PHOTO(c.photo, 700)} 700w, ${PHOTO(c.photo, 1000)} 1000w`}
            sizes="(min-width: 1024px) 22vw, 45vw"
            alt={c.alt}
            loading="lazy"
            className={cn(
              "absolute inset-y-0 right-0 -z-10 h-full w-[46%] [mask-image:linear-gradient(to_right,transparent,black_40%)] object-cover",
              c.focus,
            )}
          />
          {/* A soft shine across the top */}
          <span
            aria-hidden
            className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-1/2 bg-gradient-to-b from-white/10 to-transparent"
          />
          <div className="flex max-w-[60%] flex-col p-7 sm:p-8">
            <p className="flex items-center gap-2 text-[12.5px] font-semibold tracking-[0.08em] text-white/85 uppercase">
              <c.icon className="size-4" /> {c.eyebrow}
            </p>
            <h3 className="mt-4 text-[26px] leading-[1.15] font-bold tracking-tight sm:text-[30px]">
              {c.title}
            </h3>
            <p className="mt-3 mb-6 text-[14.5px] leading-6 text-white/80">{c.text}</p>
            <button
              type="button"
              onClick={() => onPick(c.firm)}
              className="mt-auto flex h-11 w-fit items-center gap-2 rounded-lg bg-white px-5 text-[14px] font-semibold text-[#0b1220] shadow-sm transition-transform hover:-translate-y-px"
            >
              {c.cta} <ArrowRight className="size-4" />
            </button>
          </div>
        </article>
      ))}
    </div>
  );
}
