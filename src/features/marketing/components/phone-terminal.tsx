/**
 * The Jaguar mobile trading app inside a realistic phone frame.
 *
 * Shown instead of the desktop monitor on small screens: a desktop terminal
 * shrunk to phone width becomes an unreadable picture, while a phone-sized
 * app stays crisp and legible (like real trading brands do on mobile).
 *
 * Uses the same REAL data as the desktop terminal (passed in from
 * <TerminalMockup />): live 1-minute chart, 24h high/low, real best bid/ask.
 * The account card shows what a brand-new paper account really has.
 *
 * Sizing: the screen is a size container; its font is a % of its width (cqw),
 * so the app scales with the frame and text stays ~12-16px on real phones.
 */
import { BatteryFull, ShieldCheck, Signal, Wifi } from "lucide-react";
import { JaguarMark } from "@/components/brand/jaguar-mark";
import { platformNav } from "@/config/site";
import { LiveBidAsk } from "@/features/market/components/live-bid-ask";
import { LiveCandleChart } from "@/features/market/components/live-candle-chart";
import type { Candle, MarketStats } from "@/features/market/types";
import { cn } from "@/lib/utils";

const price = (n: number) =>
  n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function PhoneTerminal({
  candles,
  stats,
  bestBid,
  bestAsk,
}: {
  candles: Candle[] | null;
  stats: MarketStats | null;
  bestBid?: number;
  bestAsk?: number;
}) {
  return (
    <PhoneFrame>
      {/* ---- Status bar (clears the Dynamic Island) ---- */}
      <div className="flex h-[3em] shrink-0 items-end justify-between px-[1.6em] pb-[0.4em] text-[0.95em] font-semibold">
        <span>9:41</span>
        <span className="flex items-center gap-[0.3em]">
          <Signal className="size-[1.05em]" />
          <Wifi className="size-[1.05em]" />
          <BatteryFull className="size-[1.25em]" />
        </span>
      </div>

      {/* ---- App header ---- */}
      <div className="flex items-center gap-[0.5em] px-[1em] pt-[0.5em]">
        <JaguarMark className="size-[1.5em]" />
        <span className="font-display text-[1.15em] font-semibold tracking-tight">jaguar</span>
        <span className="border-brand/40 text-brand-ink ml-auto rounded-[0.3em] border px-[0.4em] text-[0.75em] font-semibold tracking-wider">
          PAPER
        </span>
        <span className="tabular text-[0.9em] font-medium">$10,000.00</span>
      </div>

      {/* ---- Live chart (big price, timeframe buttons, 1-minute candles) ---- */}
      <div className="mt-[0.6em] shrink-0">
        {candles && candles.length > 0 ? (
          <LiveCandleChart
            compact
            symbol="BTCUSDT"
            name="BTC/USDT"
            initialInterval="1m"
            initialCandles={candles}
          />
        ) : (
          <div className="grid h-[12em] place-items-center text-white/40">Chart unavailable</div>
        )}
      </div>

      {/* ---- 24h stats ---- */}
      {stats && (
        <div className="tabular mx-[1em] mt-[0.4em] grid grid-cols-2 gap-[0.5em] text-[0.85em]">
          <div className="rounded-[0.6em] bg-white/[0.05] px-[0.7em] py-[0.45em]">
            <div className="text-white/45">24h high</div>
            <div>{price(stats.high24h)}</div>
          </div>
          <div className="rounded-[0.6em] bg-white/[0.05] px-[0.7em] py-[0.45em]">
            <div className="text-white/45">24h low</div>
            <div>{price(stats.low24h)}</div>
          </div>
        </div>
      )}

      {/* ---- Buy / Sell at the LIVE best bid / ask ---- */}
      <div className="mx-[1em] mt-[0.7em]">
        <LiveBidAsk symbol="BTCUSDT" initialBid={bestBid} initialAsk={bestAsk} size="phone" />
      </div>

      {/* ---- Guardrails card ---- */}
      <div className="mx-[1em] mt-[0.7em] rounded-[0.8em] border border-white/10 p-[0.8em] text-[0.85em]">
        <div className="flex items-center gap-[0.4em] text-white/70">
          <ShieldCheck className="text-brand-ink size-[1.2em]" />
          Guardrails
          <span className="text-profit ml-auto">Tilt: Calm</span>
        </div>
        <div className="mt-[0.6em] flex justify-between text-white/50">
          <span>Daily loss</span>
          <span className="tabular text-white/90">$0 / $250</span>
        </div>
        <div className="mt-[0.35em] h-[0.35em] overflow-hidden rounded-full bg-white/10">
          <div className="bg-brand h-full w-[3%] rounded-full" />
        </div>
        <div className="mt-[0.5em] flex justify-between text-white/50">
          <span>Trades today</span>
          <span className="tabular text-white/90">0 / 5</span>
        </div>
      </div>

      {/* ---- Bottom tab bar (same items as the real app's mobile nav) ---- */}
      <nav className="mt-auto grid grid-cols-4 border-t border-white/10 pt-[0.5em] pb-[1.6em] text-[0.7em]">
        {platformNav.map(({ label, icon: Icon }) => (
          <span
            key={label}
            className={cn(
              "flex flex-col items-center gap-[0.25em]",
              label === "Trade" ? "text-brand-ink" : "text-white/45",
            )}
          >
            <Icon className="size-[1.7em]" />
            {label}
          </span>
        ))}
      </nav>
    </PhoneFrame>
  );
}

/**
 * Phone hardware: rounded titanium-like frame, side buttons, Dynamic Island,
 * home indicator. The screen is a size container (`@container`) so its font
 * can be sized in `cqw`.
 */
function PhoneFrame({ children }: { children: React.ReactNode }) {
  return (
    // A dark device in both themes, so its screen keeps the dark tokens
    <div className="theme-dark relative mx-auto w-full max-w-[320px]">
      {/* Side buttons */}
      <span
        aria-hidden
        className="absolute top-[18%] -left-[3px] h-[6%] w-[3px] rounded-l bg-[#3a3a3f]"
      />
      <span
        aria-hidden
        className="absolute top-[27%] -left-[3px] h-[9%] w-[3px] rounded-l bg-[#3a3a3f]"
      />
      <span
        aria-hidden
        className="absolute top-[24%] -right-[3px] h-[12%] w-[3px] rounded-r bg-[#3a3a3f]"
      />

      {/* Frame */}
      <div className="rounded-[3rem] bg-[#050506] p-[10px] shadow-[0_40px_80px_-30px_rgb(0_0_0/0.9),0_0_0_1.5px_rgb(255_255_255/0.12)]">
        {/* Screen */}
        <div className="@container relative aspect-[9/19.5] overflow-hidden rounded-[2.4rem] bg-[#0c0c0e]">
          {/* Dynamic Island */}
          <span
            aria-hidden
            className="absolute top-[1.4%] left-1/2 z-10 h-[3.6%] w-[32%] -translate-x-1/2 rounded-full bg-black"
          />
          <div className="text-foreground flex h-full flex-col text-[4.3cqw] leading-snug">
            {children}
          </div>
          {/* Home indicator */}
          <span
            aria-hidden
            className="absolute bottom-[1.2%] left-1/2 h-[0.6%] w-[34%] -translate-x-1/2 rounded-full bg-white/70"
          />
          {/* Glass sheen */}
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 bg-[linear-gradient(120deg,rgb(255_255_255/0.06)_0%,transparent_30%)]"
          />
        </div>
      </div>
    </div>
  );
}

/** Same footprint while the data loads. */
export function PhoneTerminalSkeleton() {
  return (
    <PhoneFrame>
      <div className="h-full animate-pulse bg-white/[0.03]" />
    </PhoneFrame>
  );
}
