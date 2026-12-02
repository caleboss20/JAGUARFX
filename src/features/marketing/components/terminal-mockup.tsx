/**
 * A premium desktop display showing the Jaguar trading terminal, filled with
 * REAL market data (all cached server fetches from Binance's public API):
 *
 *   - a LIVE BTC/USDT chart (<LiveCandleChart />): streams the newest candle in
 *     real time, and the 1m-1D buttons switch timeframe
 *   - 24h stats in the header (last price, change, high, low, traded value)
 *   - the live order book: best asks (sellers) and bids (buyers) with sizes
 *   - Buy / Sell buttons streaming the LIVE best ask / best bid (<LiveBidAsk />)
 *   - a watchlist with real prices for other markets
 *
 * Only the account panel shows a brand-new paper account ($10,000, no
 * positions, guardrails unused), which is exactly what a new user gets.
 *
 * On phones (< md) a mobile-app version in a phone frame is shown instead
 * (<PhoneTerminal />): a desktop screen shrunk to phone width is unreadable.
 *
 * Sizing: everything inside the screen is in `em`, and the screen's font size
 * follows its own width (container unit `cqw`), so the terminal scales like a
 * single picture at any size while staying crisp, selectable HTML.
 */
import {
  ChartCandlestick,
  Crosshair,
  Eraser,
  Magnet,
  Minus,
  Ruler,
  Search,
  ShieldCheck,
  Type,
  UserRound,
} from "lucide-react";
import { JaguarMark } from "@/components/brand/jaguar-mark";
import { getCandles, getMarketStats, getOrderBook, getTickerQuotes } from "@/features/market/api";
import { LiveBidAsk } from "@/features/market/components/live-bid-ask";
import { LiveCandleChart } from "@/features/market/components/live-candle-chart";
import type { OrderBookLevel } from "@/features/market/types";
import { formatPercent } from "@/lib/format";
import { cn } from "@/lib/utils";
import { PhoneTerminal, PhoneTerminalSkeleton } from "./phone-terminal";

const SYMBOL = "BTCUSDT";
const DRAWING_TOOLS = [Crosshair, Minus, Ruler, Type, Magnet, Eraser] as const;

/** 59883.16 -> "59,883.16" (terminal style: no currency sign, fixed decimals). */
const price = (n: number) =>
  n.toLocaleString("en-US", {
    minimumFractionDigits: n < 10 ? 4 : 2,
    maximumFractionDigits: n < 10 ? 4 : 2,
  });
/** 1275248639 -> "1.28B" */
const compact = (n: number) =>
  n.toLocaleString("en-US", { notation: "compact", maximumFractionDigits: 2 });

export async function TerminalMockup() {
  // Fetch everything in parallel (each call is cached separately).
  const [candles, stats, book, quotes] = await Promise.all([
    getCandles(SYMBOL, "1m", 96),
    getMarketStats(SYMBOL),
    getOrderBook(SYMBOL, 10),
    getTickerQuotes(),
  ]);

  const last = candles?.at(-1);
  const bestAsk = book?.asks[0]?.price;
  const bestBid = book?.bids[0]?.price;

  return (
    <>
      {/* Phones: the mobile app in a phone frame (a shrunken desktop would be unreadable) */}
      <div className="md:hidden">
        <PhoneTerminal candles={candles} stats={stats} bestBid={bestBid} bestAsk={bestAsk} />
      </div>

      {/* Tablets and up: the desktop terminal on a monitor */}
      <div className="hidden md:block">
        <Display>
          {/* ================= Top bar ================= */}
          <header className="flex h-[2.8em] shrink-0 items-center gap-[1em] border-b border-white/[0.08] px-[1em]">
            <JaguarMark className="size-[1.5em]" />
            <div className="flex items-center gap-[0.5em] rounded-[0.35em] bg-white/[0.06] px-[0.6em] py-[0.25em]">
              <Search className="size-[1em] text-white/50" />
              <span className="font-semibold">BTCUSDT</span>
              <span className="text-white/40">Binance</span>
            </div>
            <ChartCandlestick className="size-[1.2em] text-white/60" />
            <span className="text-white/60">Indicators</span>

            {stats && (
              <div className="tabular ml-[0.5em] hidden items-center gap-[1.2em] text-[0.92em] md:flex">
                <Stat label="24h high" value={price(stats.high24h)} />
                <Stat label="24h low" value={price(stats.low24h)} />
                <Stat label="24h volume" value={`$${compact(stats.quoteVolume24h)}`} />
              </div>
            )}

            <div className="ml-auto flex items-center gap-[0.8em]">
              <span className="border-brand/40 text-brand-ink rounded-[0.3em] border px-[0.5em] py-[0.1em] text-[0.82em] font-semibold tracking-wider">
                PAPER
              </span>
              <span className="tabular font-medium">$10,000.00</span>
              <span className="grid size-[1.9em] place-items-center rounded-full bg-white/10">
                <UserRound className="size-[1.1em] text-white/70" />
              </span>
            </div>
          </header>

          {/* ================= Main area ================= */}
          <div className="flex min-h-0 flex-1">
            {/* Drawing tools */}
            <nav className="flex w-[2.8em] shrink-0 flex-col items-center gap-[1.1em] border-r border-white/[0.08] pt-[1em]">
              {DRAWING_TOOLS.map((Icon, i) => (
                <Icon
                  key={i}
                  className={cn("size-[1.2em]", i === 0 ? "text-brand-ink" : "text-white/45")}
                />
              ))}
            </nav>

            {/* Live chart: streams the newest candle; timeframe buttons switch the data */}
            <section className="flex min-w-0 flex-1 flex-col">
              {candles && candles.length > 0 ? (
                <LiveCandleChart
                  symbol={SYMBOL}
                  name="Bitcoin / TetherUS"
                  initialInterval="1m"
                  initialCandles={candles}
                />
              ) : (
                <div className="grid h-full place-items-center text-white/40">
                  Chart unavailable
                </div>
              )}
            </section>

            {/* Right panel: watchlist, order book, order ticket */}
            <aside className="flex w-[25%] shrink-0 flex-col border-l border-white/[0.08] text-[0.92em]">
              <PanelTitle>Watchlist</PanelTitle>
              <ul className="tabular px-[0.9em]">
                {quotes?.slice(0, 5).map((q) => (
                  <li key={q.symbol} className="flex items-center justify-between py-[0.22em]">
                    <span className="font-medium">{q.symbol.replace("USDT", "")}</span>
                    <span className="text-white/80">{price(q.price)}</span>
                    <span
                      className={cn(
                        "w-[4.2em] text-right",
                        q.changePercent24h >= 0 ? "text-profit" : "text-loss",
                      )}
                    >
                      {formatPercent(q.changePercent24h)}
                    </span>
                  </li>
                ))}
              </ul>

              <PanelTitle className="mt-[0.4em]">Order book</PanelTitle>
              {book && (
                <div className="tabular px-[0.9em]">
                  {/* Asks: highest at the top, best (lowest) ask just above the spread */}
                  {[...book.asks.slice(0, 4)].reverse().map((l) => (
                    <BookRow key={`a${l.price}`} level={l} side="ask" max={maxSize(book.asks)} />
                  ))}
                  <div className="my-[0.2em] flex justify-between border-y border-white/[0.08] py-[0.25em] font-semibold">
                    <span>{last ? price(last.close) : "--"}</span>
                    <span className="font-normal text-white/40">Spread</span>
                  </div>
                  {book.bids.slice(0, 4).map((l) => (
                    <BookRow key={`b${l.price}`} level={l} side="bid" max={maxSize(book.bids)} />
                  ))}
                </div>
              )}

              {/* Order ticket: buttons priced at the real best bid / ask */}
              <div className="mt-auto border-t border-white/[0.08] p-[0.9em]">
                <div className="flex gap-[1em] text-white/50">
                  <span className="text-foreground border-brand border-b pb-[0.15em]">Market</span>
                  <span>Limit</span>
                  <span>Stop</span>
                </div>
                <div className="mt-[0.6em]">
                  <LiveBidAsk symbol={SYMBOL} initialBid={bestBid} initialAsk={bestAsk} />
                </div>
              </div>
            </aside>
          </div>

          {/* ================= Bottom panel: account + guardrails ================= */}
          <footer className="flex h-[2.6em] shrink-0 items-center gap-[1.4em] border-t border-white/[0.08] px-[1em] text-[0.92em]">
            <span className="text-foreground">Positions (0)</span>
            <span className="text-white/50">Orders (0)</span>
            <span className="text-white/50">Journal</span>
            <div className="tabular ml-auto flex items-center gap-[1.2em] text-white/60">
              <span className="flex items-center gap-[0.35em]">
                <ShieldCheck className="text-brand-ink size-[1.1em]" />
                Daily loss <span className="text-white/90">$0 / $250</span>
              </span>
              <span>
                Trades <span className="text-white/90">0 / 5</span>
              </span>
              <span>
                Tilt <span className="text-profit">Calm</span>
              </span>
            </div>
          </footer>
        </Display>
      </div>
    </>
  );
}

/* ---------------- Small building blocks ---------------- */

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <span className="leading-tight">
      <span className="block text-[0.82em] text-white/40">{label}</span>
      <span className="text-white/85">{value}</span>
    </span>
  );
}

function PanelTitle({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("px-[0.9em] pt-[0.7em] pb-[0.3em] font-semibold text-white/70", className)}>
      {children}
    </div>
  );
}

const maxSize = (levels: OrderBookLevel[]) => Math.max(...levels.slice(0, 4).map((l) => l.size));

/** One order book row with a depth bar showing its size relative to the largest. */
function BookRow({
  level,
  side,
  max,
}: {
  level: OrderBookLevel;
  side: "bid" | "ask";
  max: number;
}) {
  const width = `${Math.max(4, (level.size / (max || 1)) * 100)}%`;
  return (
    <div className="relative flex justify-between py-[0.12em]">
      <span
        aria-hidden
        className={cn("absolute inset-y-0 right-0", side === "bid" ? "bg-profit/15" : "bg-loss/15")}
        style={{ width }}
      />
      <span className={cn("relative", side === "bid" ? "text-profit" : "text-loss")}>
        {price(level.price)}
      </span>
      <span className="relative text-white/70">{level.size.toFixed(5)}</span>
    </div>
  );
}

/**
 * Premium display hardware: thin black bezel with a glass sheen, a camera dot,
 * and an aluminium neck + foot. `@container` turns the screen into a size
 * container so its font can be sized in `cqw` (percent of screen width).
 */
function Display({ children }: { children: React.ReactNode }) {
  return (
    // A dark device in both themes, so its screen keeps the dark tokens
    <div className="theme-dark w-full">
      {/* Bezel */}
      <div className="relative rounded-[1.6%/2.6%] bg-[#050506] p-[1.1%] shadow-[0_40px_80px_-30px_rgb(0_0_0/0.8),0_0_0_1px_rgb(255_255_255/0.08)]">
        {/* Camera */}
        <span
          aria-hidden
          className="absolute top-[0.45%] left-1/2 size-[0.5%] min-h-1 min-w-1 -translate-x-1/2 rounded-full bg-[#1d1d22]"
        />
        {/* Screen */}
        <div className="@container relative aspect-[16/10] overflow-hidden rounded-[0.5%/0.8%] bg-[#0c0c0e]">
          <div className="text-foreground flex h-full flex-col text-[1.18cqw] leading-normal">
            {children}
          </div>
          {/* Glass sheen: a very soft diagonal highlight, like a real screen */}
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 bg-[linear-gradient(115deg,rgb(255_255_255/0.05)_0%,transparent_35%)]"
          />
        </div>
      </div>
      {/* Aluminium neck */}
      <div className="mx-auto h-[clamp(36px,7vw,84px)] w-[18%] bg-[linear-gradient(90deg,#8e8e93_0%,#d8d8dc_45%,#b9b9be_70%,#86868b_100%)] [clip-path:polygon(8%_0,92%_0,100%_100%,0_100%)]" />
      {/* Aluminium foot */}
      <div className="mx-auto h-[clamp(6px,1.1vw,12px)] w-[38%] rounded-t-sm rounded-b-[40%] bg-[linear-gradient(180deg,#e2e2e6_0%,#a5a5aa_100%)] shadow-[0_10px_20px_-6px_rgb(0_0_0/0.7)]" />
    </div>
  );
}

/** Same footprint while the data loads. */
export function TerminalMockupSkeleton() {
  return (
    <>
      <div className="md:hidden">
        <PhoneTerminalSkeleton />
      </div>
      <div className="hidden md:block">
        <Display>
          <div className="h-full animate-pulse bg-white/[0.03]" />
        </Display>
      </div>
    </>
  );
}
