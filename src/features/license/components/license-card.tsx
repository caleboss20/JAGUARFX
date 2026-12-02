/**
 * Step 3 visual: the Jaguar Trading License as a physical card.
 *
 * Inspired by Apple Card's restraint: dark brushed metal, the name etched
 * into it, nothing else. A "LICENSED" rubber stamp lands on it as the
 * visitor scrolls (scroll-driven `.stamp-in`, see globals.css).
 *
 * Standard card proportions (85.6 x 54 mm => aspect ratio 1.586).
 * Server Component: pure HTML + CSS.
 */
import { JaguarMark } from "@/components/brand/jaguar-mark";

export function LicenseCard() {
  return (
    <div className="relative mx-auto w-full max-w-[340px]">
      <div className="theme-dark relative aspect-[1.586] overflow-hidden rounded-2xl border border-white/15 bg-[linear-gradient(135deg,#2a2a2e_0%,#141416_45%,#1f1f22_100%)] p-[6%] shadow-[0_30px_60px_-25px_rgb(0_0_0/0.9)]">
        {/* Brushed-metal texture: very fine diagonal lines */}
        <div
          aria-hidden
          className="absolute inset-0 bg-[repeating-linear-gradient(115deg,rgb(255_255_255/0.025)_0px,rgb(255_255_255/0.025)_1px,transparent_1px,transparent_4px)]"
        />
        {/* Soft light reflection across the metal */}
        <div
          aria-hidden
          className="absolute inset-0 bg-[linear-gradient(110deg,transparent_30%,rgb(255_255_255/0.07)_45%,transparent_60%)]"
        />

        <div className="relative flex h-full flex-col">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5">
              <JaguarMark className="size-6" />
              <span className="font-display text-base font-semibold tracking-tight">jaguar</span>
            </span>
            <span className="text-[9px] font-semibold tracking-[0.25em] text-white/50">
              TRADING LICENSE
            </span>
          </div>

          <div className="mt-auto">
            <div className="text-[9px] tracking-[0.2em] text-white/40">LICENSE HOLDER</div>
            {/* "Etched" look: light text with a dark inner shadow */}
            <div className="mt-0.5 text-lg font-medium tracking-[0.12em] text-white/80 [text-shadow:0_1px_0_rgb(0_0_0/0.8)]">
              YOUR NAME
            </div>
            <div className="mt-2 flex justify-between text-[10px] tracking-wider text-white/45">
              <span>30 / 30 DAYS DISCIPLINED</span>
              <span>LIVE TRADING</span>
            </div>
          </div>
        </div>

        {/* Rubber stamp */}
        <div
          className="stamp-in border-brand text-brand-ink absolute top-[24%] right-[6%] rotate-[-12deg] rounded-md border-[3px] px-2 py-0.5 text-base font-black tracking-[0.15em] [mix-blend-mode:screen] shadow-[0_0_24px_rgb(255_163_26/0.25)] sm:top-[30%] sm:right-[8%] sm:px-3 sm:py-1 sm:text-xl"
          style={{ animationRange: "cover 44% cover 50%" }}
        >
          LICENSED
        </div>
      </div>
    </div>
  );
}
