"use client";
/**
 * The News page's markets, TradingView-watchlist style: one table grouped
 * Indices / Stocks / Commodities / Forex / Crypto with Last, Chg%, Chg,
 * Volume and how many headlines are about each one. Click a row and a panel
 * slides in from the right: "Why is it moving?" with the stories about it.
 *
 * Prices: crypto live from Binance (like the Trade screen); everything else
 * from our Yahoo Finance quotes (about a minute old), so forex works even
 * where the OANDA feed isn't set up.
 */
import { ArrowRight, ChevronRight, ExternalLink, Eye, X } from "lucide-react";
import Link from "next/link";
import { useEffect } from "react";
import { cn } from "@/lib/utils";
import { formatQuote } from "@/lib/format";
import { useLiveTick } from "@/features/market/live-store";
import { MARKETS, marketInfo } from "@/features/market/symbols";
import { isAbout, pictureSrc, timeAgo, type Headline } from "../headlines";
import { compactNumber, dayChange, GROUP_LABELS, WATCHLIST, type Quote } from "../quotes";
import { MarketIcon } from "./market-icon";
import { storyLink } from "./story-reader";

type Group = keyof typeof GROUP_LABELS;

export type BoardRow = {
  id: string;
  code: string;
  name: string;
  group: Group;
  unit: string;
  /** The Jaguar market to open on the Trade screen; none = watch only. */
  trade?: string;
  /** Binance symbol for live crypto prices. */
  crypto?: string;
};

const GROUP_ORDER: Group[] = ["indices", "stocks", "commodities", "forex", "crypto"];

export const ALL_ROWS: BoardRow[] = [
  ...WATCHLIST.map((w) => ({
    id: w.id,
    code: w.code,
    name: w.name,
    group: w.group,
    unit: w.unit,
    trade: w.trade && marketInfo(w.trade) ? w.trade : undefined,
  })),
  ...MARKETS.filter((m) => m.kind === "crypto").map((m) => ({
    id: m.symbol,
    code: m.displayName.replace("/", ""),
    name: m.name,
    group: "crypto" as const,
    unit: "USD",
    trade: m.symbol,
    crypto: m.symbol,
  })),
];

/** The row for a market id, a Jaguar symbol (XAU_USD -> Gold) or a coin ("BTC"). */
export function rowFor(id: string): BoardRow | undefined {
  return ALL_ROWS.find(
    (r) => r.id === id || (r.trade === id && r.group !== "crypto") || r.id === `${id}USDT`,
  );
}

type Price = { price: number; pct: number; chg: number; volume?: number };

const sign = (n: number) => (n >= 0 ? "+" : "−");
const tone = (n?: number) => (n === undefined ? "" : n >= 0 ? "text-profit" : "text-loss");

// ---------------------------------------------------------------------------
// Table
// ---------------------------------------------------------------------------

const th = "text-muted py-3 text-right text-[13.5px] font-normal";

export function MarketsBoard({
  rows,
  quotes,
  headlines,
  selected,
  onPick,
  grouped = true,
}: {
  rows: BoardRow[];
  quotes: Map<string, Quote>;
  headlines: Headline[];
  selected?: string | null;
  onPick: (id: string) => void;
  grouped?: boolean;
}) {
  const groups = grouped
    ? GROUP_ORDER.map((g) => ({ g, rows: rows.filter((r) => r.group === g) })).filter(
        (x) => x.rows.length,
      )
    : [{ g: null, rows }];
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[620px] table-fixed">
        <thead className="border-border/70 border-b">
          <tr>
            <th className={cn(th, "pl-3 text-left")}>Market</th>
            <th className={cn(th, "w-[150px]")}>Last</th>
            <th className={cn(th, "w-[96px]")}>Chg%</th>
            <th className={cn(th, "hidden w-[110px] md:table-cell")}>Chg</th>
            <th
              className={cn(th, "hidden w-[100px] lg:table-cell")}
              title="How much was traded today: shares for stocks, contracts for commodities, US dollars for crypto"
            >
              Volume
            </th>
            <th className={cn(th, "hidden w-[130px] pr-3 lg:table-cell")}>In the news</th>
          </tr>
        </thead>
        {groups.map(({ g, rows: list }) => (
          <tbody key={g ?? "all"}>
            {g && (
              <tr className="border-border/60 border-b">
                <td
                  colSpan={6}
                  className="text-muted px-3 pt-5 pb-2 text-[12.5px] font-semibold tracking-[0.08em] uppercase"
                >
                  {GROUP_LABELS[g]}
                </td>
              </tr>
            )}
            {list.map((r) => {
              const stories = headlines.filter((h) => isAbout(h, r.id)).length;
              const props = {
                row: r,
                stories,
                selected: selected === r.id,
                onPick: () => onPick(r.id),
              };
              return r.crypto ? (
                <CryptoRow key={r.id} {...props} />
              ) : (
                <QuoteRow key={r.id} {...props} quote={quotes.get(r.id)} />
              );
            })}
          </tbody>
        ))}
      </table>
    </div>
  );
}

type RowProps = { row: BoardRow; stories: number; selected: boolean; onPick: () => void };

function CryptoRow(props: RowProps) {
  return <RowView {...props} price={useCryptoPrice(props.row.crypto!)} />;
}

function QuoteRow({ quote, ...props }: RowProps & { quote?: Quote }) {
  return <RowView {...props} price={quotePrice(quote)} />;
}

function useCryptoPrice(symbol: string): Price | undefined {
  const tick = useLiveTick(symbol);
  if (!tick) return undefined;
  const pct = tick.changePercent24h;
  return {
    price: tick.price,
    pct,
    chg: tick.price - tick.price / (1 + pct / 100),
    volume: tick.volume24h,
  };
}

function quotePrice(q?: Quote): Price | undefined {
  if (!q) return undefined;
  const { chg, pct } = dayChange(q);
  return { price: q.price, pct, chg, volume: q.volume };
}

function RowView({ row, stories, selected, onPick, price }: RowProps & { price?: Price }) {
  return (
    <tr
      onClick={onPick}
      onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), onPick())}
      tabIndex={0}
      role="button"
      aria-label={`${row.name}: why is it moving?`}
      className={cn(
        "border-border/60 hover:bg-foreground/[0.03] focus-visible:bg-foreground/[0.04] cursor-pointer border-b outline-none",
        selected && "bg-brand/[0.08] hover:bg-brand/[0.1]",
      )}
    >
      <td className="py-3 pl-3">
        <span className="flex min-w-0 items-center gap-3">
          <MarketIcon id={row.id} className="size-8" />
          <span className="bg-foreground/[0.06] shrink-0 rounded-md px-2 py-1 text-[13px] font-bold">
            {row.code}
          </span>
          <span className="text-foreground/85 truncate text-[14.5px]">{row.name}</span>
        </span>
      </td>
      <td className="tabular py-3 text-right text-[15px] whitespace-nowrap">
        {price ? formatQuote(price.price) : "—"}
        <span className="text-muted ml-1 text-[10.5px]">{row.unit}</span>
      </td>
      <td className={cn("tabular py-3 text-right text-[15px]", tone(price?.pct))}>
        {price ? `${sign(price.pct)}${Math.abs(price.pct).toFixed(2)}%` : "—"}
      </td>
      <td
        className={cn("tabular hidden py-3 text-right text-[15px] md:table-cell", tone(price?.chg))}
      >
        {price ? `${sign(price.chg)}${formatQuote(Math.abs(price.chg))}` : "—"}
      </td>
      <td className="tabular text-foreground/80 hidden py-3 text-right text-[14.5px] lg:table-cell">
        {price?.volume ? `${row.crypto ? "$" : ""}${compactNumber(price.volume)}` : "—"}
      </td>
      <td className="hidden py-3 pr-3 text-right text-[14px] lg:table-cell">
        {stories ? (
          <span className="text-brand-ink inline-flex items-center gap-0.5 font-semibold">
            {stories} stor{stories === 1 ? "y" : "ies"} <ChevronRight className="size-4" />
          </span>
        ) : (
          <span className="text-muted">—</span>
        )}
      </td>
    </tr>
  );
}

// ---------------------------------------------------------------------------
// "Why is it moving?" panel
// ---------------------------------------------------------------------------

export function MarketDrawer({
  row,
  quotes,
  headlines,
  now,
  onClose,
}: {
  row: BoardRow;
  quotes: Map<string, Quote>;
  headlines: Headline[];
  now: number;
  onClose: () => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const about = headlines.filter((h) => isAbout(h, row.id));
  return (
    <div
      className="fixed inset-0 z-50"
      role="dialog"
      aria-modal
      aria-label={`Why is ${row.name} moving?`}
    >
      <button
        type="button"
        aria-label="Close"
        onClick={onClose}
        className="animate-fade-in absolute inset-0 bg-black/25"
      />
      <aside className="bg-surface border-border animate-drawer-in absolute top-0 right-0 flex h-full w-full max-w-[460px] flex-col border-l shadow-2xl">
        <header className="border-border/70 flex items-start gap-3 border-b px-6 pt-6 pb-5">
          <MarketIcon id={row.id} className="size-11" />
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-2">
              <span className="bg-foreground/[0.06] rounded-md px-2 py-0.5 text-[13px] font-bold">
                {row.code}
              </span>
              <span className="text-muted text-[12.5px]">{GROUP_LABELS[row.group]}</span>
            </p>
            <p className="mt-1 truncate text-[17px] font-semibold">{row.name}</p>
            {row.crypto ? (
              <CryptoPriceLine symbol={row.crypto} unit={row.unit} />
            ) : (
              <PriceLine
                price={quotePrice(quotes.get(row.id))}
                unit={row.unit}
                span="since yesterday's close"
              />
            )}
            <Facts row={row} quote={quotes.get(row.id)} />
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="text-muted hover:text-foreground hover:bg-foreground/5 -mt-1 -mr-2 grid size-9 place-items-center rounded-lg"
          >
            <X className="size-5" />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto px-6 py-5">
          <h3 className="text-[20px] font-bold tracking-tight">Why is it moving?</h3>
          <p className="text-muted mt-1 text-[13.5px]">
            {about.length
              ? `${about.length} recent ${about.length === 1 ? "story mentions" : "stories mention"} it. Newest first:`
              : "No recent headlines about it. Prices also move with no news at all."}
          </p>
          <ul className="mt-4 space-y-1">
            {about.slice(0, 12).map((h) => (
              <li key={h.id}>
                <a
                  {...storyLink(h)}
                  className="hover:bg-foreground/[0.035] group -mx-2 flex gap-3 rounded-xl p-2"
                >
                  {h.image ? (
                    // eslint-disable-next-line @next/next/no-img-element -- remote feed images
                    <img
                      src={pictureSrc(h.image)}
                      alt=""
                      loading="lazy"
                      className="bg-foreground/5 h-[60px] w-[88px] shrink-0 rounded-lg object-cover"
                    />
                  ) : (
                    <span className="bg-foreground/5 text-muted grid h-[60px] w-[88px] shrink-0 place-items-center rounded-lg text-[11px] font-semibold">
                      {h.source}
                    </span>
                  )}
                  <span className="min-w-0">
                    <span className="line-clamp-2 text-[14.5px] leading-snug font-medium group-hover:underline">
                      {h.title}
                    </span>
                    <span className="text-muted mt-1 flex items-center gap-1 text-[12.5px]">
                      {timeAgo(h.at, now)} · {h.source}
                      <ExternalLink className="size-3" />
                    </span>
                  </span>
                </a>
              </li>
            ))}
          </ul>
          <p className="bg-foreground/[0.035] text-foreground/80 mt-5 rounded-xl p-3.5 text-[13px] leading-relaxed">
            News is one clue, not the whole story: big traders buying or selling, or a price level
            many people watch, can move a market too.
          </p>
        </div>

        <footer className="border-border/70 border-t px-6 py-4">
          {row.trade ? (
            <Link
              href={`/trade?symbol=${row.trade}`}
              className="bg-brand text-brand-foreground flex h-11 items-center justify-center gap-2 rounded-xl text-[14.5px] font-semibold hover:opacity-90"
            >
              Open the chart and practise <ArrowRight className="size-4" />
            </Link>
          ) : (
            <p className="text-muted flex items-center gap-2 text-[13px]">
              <Eye className="size-4 shrink-0" />
              Watch only: Jaguar practises crypto and forex for now. Following big markets helps you
              understand what moves yours.
            </p>
          )}
        </footer>
      </aside>
    </div>
  );
}

function CryptoPriceLine({ symbol, unit }: { symbol: string; unit: string }) {
  return <PriceLine price={useCryptoPrice(symbol)} unit={unit} span="in 24 hours" />;
}

function PriceLine({ price, unit, span }: { price?: Price; unit: string; span: string }) {
  if (!price) return <p className="text-muted mt-1 text-[13.5px]">Loading the price…</p>;
  return (
    <p className="mt-1 flex flex-wrap items-baseline gap-x-2">
      <span className="tabular text-[24px] font-bold">{formatQuote(price.price)}</span>
      <span className="text-muted text-[11px]">{unit}</span>
      <span className={cn("tabular text-[14px] font-semibold", tone(price.pct))}>
        {sign(price.chg)}
        {formatQuote(Math.abs(price.chg))} ({sign(price.pct)}
        {Math.abs(price.pct).toFixed(2)}%)
      </span>
      <span className="text-muted text-[12px]">{span}</span>
    </p>
  );
}

/** Plain-English facts under the price: what one share costs, how much traded today. */
function Facts({ row, quote }: { row: BoardRow; quote?: Quote }) {
  const facts: string[] = [];
  if (row.group === "stocks" && quote)
    facts.push(`1 share of ${row.name.split(/[ ,]/)[0]} costs $${formatQuote(quote.price, 2)}`);
  if (quote?.volume) {
    const what =
      row.group === "stocks" ? "shares" : row.group === "commodities" ? "contracts" : "units";
    facts.push(`${compactNumber(quote.volume)} ${what} traded today`);
  }
  if (!facts.length) return null;
  return <p className="text-foreground/70 mt-1.5 text-[12.5px]">{facts.join(" · ")}</p>;
}
