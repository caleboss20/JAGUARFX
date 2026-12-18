"use client";
/**
 * One student's trade on the real chart: what they did, whether it kept the
 * rules, what they wrote before it, and a replay. A trade that is still running
 * follows the market as the mentor watches.
 *
 * The chart is the journal's (ReplayChart), drawn from the prices the database
 * keeps. The candles come from the market as for any chart, so nothing but the
 * trade itself is ever taken from the student. A made-up trade has made-up
 * candles, and says so.
 *
 * It fills the window like the screen trades are placed on, with nothing to scroll
 * past: one bar on top, the chart, the details on the right and the student's
 * other trades at the bottom. Both panels fold away.
 */
import Link from "next/link";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  fitsTimeframe,
  ReplayChart,
  TIMEFRAMES,
  timeframesFor,
  type TimeframeId,
} from "@/features/journal/components/trade-replay-chart";
import { priceInR, type ReplayTrade } from "@/features/journal/replay-trade";
import { useLiveTick } from "@/features/market/live-store";
import { formatQuote } from "@/lib/format";
import { cn } from "@/lib/utils";
import { dayOrder, nthText } from "../../shared/results/day-order";
import { DataTable } from "../../shared/components/data-table";
import { Face } from "../../shared/components/face";
import { Replies } from "../../shared/components/replies";
import { Result } from "../../shared/components/trade-list";
import { clockTime, resultColour, rText, shortDay, sinceText } from "../../shared/components/words";
import { exampleReplay } from "../../shared/example/example-replay";
import { replayOfClassTrade, type OneTrade } from "../../shared/results/one-trade";
import { marketName } from "../../shared/rules/class-rules";
import {
  endedAt,
  lengthText,
  ruleRows,
  sessionText,
  tradeBefore,
} from "../../shared/results/trade-facts";
import { BREAK_TEXT, RECORD_TEXT, resultR } from "../../shared/rules/trade-rules";

import { useFurthest } from "./use-furthest";

const NO_DRAWINGS: never[] = [];
const PILL =
  "bg-surface-raised rounded-full px-3.5 py-1.5 text-[12.5px] font-semibold transition-colors";

export function TradePage({
  found,
  now,
  example,
  hrefOf,
  backHref,
}: {
  found: OneTrade;
  now: number;
  example: boolean;
  hrefOf: (tradeId: string) => string;
  /** The student in their class. */
  backHref: string;
}) {
  const { student, trade, task, breaks } = found;
  // The example's candles are made once, so they don't change while the mentor looks.
  const [openedPageAt] = useState(now);
  const lasted = (found.running ? openedPageAt : found.trade.closedAt) - trade.openedAt;
  // Picked by the mentor; until then the one where this trade reads best.
  const [picked, setPicked] = useState<TimeframeId | null>(null);
  const wanted = TIMEFRAMES.find((t) => t.api === picked);
  const timeframe =
    wanted && fitsTimeframe(lasted, wanted) ? wanted.api : timeframesFor(lasted).setup.api;
  const [details, setDetails] = useState(true);
  const [others, setOthers] = useState(false);
  // The page underneath must not scroll behind this one.
  useEffect(() => {
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = before;
    };
  }, []);
  // A new answer from the database is a new copy of the same trade: only what's in it counts.
  const facts = JSON.stringify(trade);
  const replay = useMemo(() => {
    const same = JSON.parse(facts) as typeof trade;
    return example ? exampleReplay(same, openedPageAt) : replayOfClassTrade(same);
  }, [facts, example, openedPageAt]);

  return (
    <div className="bg-background fixed inset-0 z-50 flex flex-col">
      <header className="border-border flex shrink-0 flex-wrap items-center gap-x-5 gap-y-2 border-b px-4 py-2.5">
        <Link href={backHref} className={cn(PILL, "hover:bg-foreground/10")}>
          Back
        </Link>
        <div className="flex min-w-0 items-center gap-3">
          <Face student={student} className="size-9 text-[12px]" />
          <div className="min-w-0">
            <h1 dir="auto" className="truncate text-[15px] leading-tight font-semibold">
              {student.name}
            </h1>
            <p className="text-muted tabular text-[12.5px]">
              {trade.side === "buy" ? "Buy" : "Sell"} {marketName(trade.symbol)},{" "}
              {found.running
                ? `opened ${sinceText(trade.openedAt, now)}`
                : `${shortDay(trade.openedAt)}, ${clockTime(trade.openedAt)} to ${clockTime(found.trade.closedAt)}`}
            </p>
          </div>
        </div>
        <p className="text-[17px] leading-none font-semibold [&>span]:text-[17px]">
          {found.running ? (
            replay && <RunningResult replay={replay} />
          ) : (
            <Result pct={found.trade.resultPct} r={resultR(found.trade)} />
          )}
          <span className="text-muted mt-1 block text-[12px]! font-normal">
            {found.running ? "right now" : "result"}
          </span>
        </p>
        {replay && !replay.madeUp && (
          <div
            role="group"
            aria-label="Candles"
            className="bg-surface-raised flex rounded-full p-1"
          >
            {TIMEFRAMES.map((t) => {
              const fits = fitsTimeframe(lasted, t);
              return (
                <button
                  key={t.api}
                  type="button"
                  disabled={!fits}
                  title={fits ? undefined : "This trade ran too long for candles this small"}
                  aria-pressed={timeframe === t.api}
                  onClick={() => setPicked(t.api)}
                  className={cn(
                    "rounded-full px-3 py-1 text-[12.5px] font-medium transition-colors disabled:opacity-40",
                    timeframe === t.api
                      ? "bg-foreground text-background"
                      : "text-muted hover:text-foreground",
                  )}
                >
                  {t.label}
                </button>
              );
            })}
          </div>
        )}
        {replay?.madeUp && (
          <p className="text-muted text-[12.5px]">
            Example: the trade and its candles are made up.
          </p>
        )}
        <div className="ml-auto flex items-center gap-2">
          {found.count > 1 && (
            <nav aria-label="Other trades" className="flex items-center gap-2">
              <Step href={found.earlier && hrefOf(found.earlier)}>Earlier</Step>
              <span className="text-muted tabular text-[12.5px]">
                {found.place} of {found.count}
              </span>
              <Step href={found.later && hrefOf(found.later)}>Later</Step>
            </nav>
          )}
          <PanelButton on={details} onClick={() => setDetails(!details)}>
            Details
          </PanelButton>
          <PanelButton on={others} onClick={() => setOthers(!others)}>
            All trades
          </PanelButton>
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        <section aria-label="Chart" className="min-w-0 flex-1 p-3">
          {replay ? (
            <ReplayChart
              // Another trade, or one that just closed, starts its own replay.
              key={`${trade.id} ${found.running}`}
              trade={replay}
              drawings={NO_DRAWINGS}
              view="setup"
              timeframe={timeframe}
              whose="their"
            />
          ) : (
            <p className="text-muted py-16 text-center text-[13.5px]">
              This trade came without its prices, so it can&apos;t be drawn.
            </p>
          )}
        </section>

        {details && (
          <aside
            aria-label="Details"
            className="border-border w-[320px] shrink-0 space-y-8 overflow-y-auto border-l p-5"
          >
            <section>
              <h2 className="text-[15px] font-semibold">
                {breaks.length === 0 ? "Follows your rules" : brokenText(breaks.length)}
              </h2>
              {!found.running && found.trade.record && RECORD_TEXT[found.trade.record] && (
                <p className="text-muted mt-1 text-[12.5px]">{RECORD_TEXT[found.trade.record]}</p>
              )}
              {breaks.includes("record") && (
                <p className="text-brand-ink mt-1 text-[13px] font-medium">{BREAK_TEXT.record}</p>
              )}
              <Rules found={found} />
            </section>
            <section>
              <h2 className="text-[15px] font-semibold">What they wrote before the trade</h2>
              {task.questions.length > 0 && trade.replies?.length ? (
                <Replies questions={task.questions} replies={trade.replies} plain />
              ) : (
                <p className="text-muted mt-3 text-[13.5px]">
                  {task.questions.length > 0
                    ? "Nothing yet."
                    : "This assignment has no questions. You can add some when you set the next one."}
                </p>
              )}
            </section>
            <section>
              <h2 className="text-[15px] font-semibold">The trade</h2>
              <Facts found={found} replay={replay} now={now} />
            </section>
          </aside>
        )}
      </div>

      {others && (
        <section
          aria-label="All their trades in this class"
          className="border-border h-[34vh] shrink-0 overflow-y-auto border-t px-4 pb-4"
        >
          <AllTrades found={found} hrefOf={hrefOf} />
        </section>
      )}
    </div>
  );
}

/** What the trade stands at, from the live price and not from the student. */
function RunningResult({ replay }: { replay: ReplayTrade }) {
  const live = useLiveTick(replay.symbol)?.price;
  const price = replay.madeUp ? replay.madeUp.bars.at(-1)?.close : live;
  if (price === undefined) return <span className="text-muted">…</span>;
  const r = priceInR(replay, price);
  if (r === null) return <span className="tabular">{formatQuote(price)}</span>;
  return <span className={cn("tabular", resultColour(r))}>{rText(r, 2)}</span>;
}

/** Every figure about the trade, in one grid. */
function Facts({
  found,
  replay,
  now,
}: {
  found: OneTrade;
  replay: ReplayTrade | null;
  now: number;
}) {
  const { trade, task } = found;
  const far = useFurthest(replay, now);
  const before = tradeBefore(closedOf(found.all), trade);
  const exit = replay?.exits[0]?.price ?? null;
  const ended = replay && endedAt({ ...replay, exit });
  const r = (n: number | undefined) =>
    far === undefined ? "…" : n === undefined ? "Not known" : `About ${rText(n)}`;
  const place = placesOf(found).get(trade.id);
  const ofTask = found.all.filter((f) => f.task.id === task.id);
  const facts: [string, ReactNode][] = [
    ...(replay
      ? ([
          ["Entry", formatQuote(replay.entry)],
          ["Stop loss", replay.stop === null ? "None" : formatQuote(replay.stop)],
          ["Take profit", replay.target === null ? "None" : formatQuote(replay.target)],
          ["Exit", exit === null ? "Still open" : formatQuote(exit)],
        ] as [string, ReactNode][])
      : []),
    ["Risked", trade.riskPct === null ? "Unknown, no stop" : `${trade.riskPct}%`],
    ["Aimed for", trade.reward === null ? "No target" : `1:${trade.reward}`],
    ["Best it stood at", r(far?.best)],
    ["Worst it stood at", r(far?.worst)],
    [
      found.running ? "Open for" : "Held for",
      lengthText((found.running ? now : found.trade.closedAt) - trade.openedAt),
    ],
    ["Session", sessionText(trade.openedAt)],
    ...(ended ? ([["How it ended", ended]] as [string, ReactNode][]) : []),
    [
      "Trade before it",
      before ? (
        <>
          <Result pct={before.trade.resultPct} r={resultR(before.trade)} />,{" "}
          {lengthText(before.gapMs)} earlier
        </>
      ) : (
        "None, this is the first"
      ),
    ],
    ["Trade of the day", place ? `${nthText(place.nth)} of ${place.of}` : "Not known"],
    [
      "For this assignment",
      `${nthText(ofTask.findIndex((f) => f.trade.id === trade.id) + 1)} trade, ${task.trades} to make`,
    ],
    ["Strategy", trade.strategy ?? "Not named"],
    ["Assignment", task.title],
  ];
  return (
    <dl className="tabular mt-4 grid grid-cols-2 gap-x-6 gap-y-5">
      {facts.map(([name, value]) => (
        <div key={name} className="min-w-0">
          <dt className="text-muted text-[12.5px]">{name}</dt>
          <dd dir="auto" className="mt-0.5 text-[14.5px] font-medium break-words">
            {value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** Each rule the mentor set, beside what the student did. */
function Rules({ found }: { found: OneTrade }) {
  const { trade, task, breaks } = found;
  const rows = ruleRows(
    trade,
    task,
    breaks,
    closedOf(found.all.filter((f) => f.task.id === task.id)),
  );
  if (rows.length === 0)
    return <p className="text-muted mt-3 text-[13.5px]">This assignment has no rules.</p>;
  const verdict = (kept: boolean | null) =>
    kept === null ? (
      <span className="text-muted">Not known yet</span>
    ) : kept ? (
      "Kept"
    ) : (
      <span className="text-brand-ink font-semibold">Broken</span>
    );
  return (
    <ul className="tabular mt-4 space-y-3.5 text-[13.5px]">
      {rows.map((row) => (
        <li key={row.rule}>
          <p className="flex justify-between gap-3 font-medium">
            {row.name} <span className="shrink-0 font-normal">{verdict(row.kept)}</span>
          </p>
          <p className="text-muted text-[12.5px]">
            {row.did}. You set: {row.set}
          </p>
        </li>
      ))}
    </ul>
  );
}

const TRADES_SHOWN = 10;
const TRADES_MORE = 50;

/** The student's trades, the latest first, to jump to any of them. */
function AllTrades({ found, hrefOf }: { found: OneTrade; hrefOf: (tradeId: string) => string }) {
  const [shown, setShown] = useState(TRADES_SHOWN);
  const latest = [...found.all].reverse();
  const places = placesOf(found);
  return (
    <div className="mt-4">
      <DataTable
        label="All their trades in this class"
        columns={[
          { name: "Trade" },
          { name: "Opened" },
          { name: "That day" },
          { name: "Session" },
          { name: "Held for", right: true },
          { name: "Risked", right: true },
          { name: "Aimed for", right: true },
          { name: "Rules" },
          { name: "Result", right: true },
        ]}
        rows={latest.slice(0, shown).map((f) => ({
          id: `${f.task.id} ${f.trade.id}`,
          href: hrefOf(f.trade.id),
          current: f.trade.id === found.trade.id,
          cells: [
            `${f.trade.side === "buy" ? "Buy" : "Sell"} ${marketName(f.trade.symbol)}`,
            `${shortDay(f.trade.openedAt)}, ${clockTime(f.trade.openedAt)}`,
            nthText(places.get(f.trade.id)?.nth ?? 1),
            sessionText(f.trade.openedAt),
            f.running ? "Open" : lengthText(f.trade.closedAt - f.trade.openedAt),
            f.trade.riskPct === null ? "Unknown" : `${f.trade.riskPct}%`,
            f.trade.reward === null ? "No target" : `1:${f.trade.reward}`,
            f.breaks.length === 0 ? (
              "All kept"
            ) : (
              <span key="rules" className="text-brand-ink font-medium">
                {f.breaks.map((b) => BREAK_TEXT[b]).join(", ")}
              </span>
            ),
            f.running ? (
              <span key="result" className="text-muted">
                Still open
              </span>
            ) : (
              <Result key="result" pct={f.trade.resultPct} r={resultR(f.trade)} />
            ),
          ],
        }))}
      />
      {latest.length > shown && (
        <button
          type="button"
          onClick={() => setShown(shown + TRADES_MORE)}
          className="mt-4 text-[13.5px] font-semibold underline underline-offset-2"
        >
          Show {Math.min(TRADES_MORE, latest.length - shown)} more of {latest.length}
        </button>
      )}
    </div>
  );
}

/** Which trade of its day each one was, on the class's clock. */
const placesOf = ({ all, task }: OneTrade) =>
  dayOrder(
    all.map((f) => f.trade),
    task.timeZone,
  );
const closedOf = (all: OneTrade["all"]) => all.flatMap((f) => (f.running ? [] : [f.trade]));
const brokenText = (n: number) => (n === 1 ? "Broke 1 of your rules" : `Broke ${n} of your rules`);

/** Opens and folds a panel. */
function PanelButton({
  on,
  onClick,
  children,
}: {
  on: boolean;
  onClick: () => void;
  children: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn(PILL, on ? "bg-foreground text-background" : "hover:bg-foreground/10")}
    >
      {children}
    </button>
  );
}

/** A step that leads nowhere stays in its place, faded, so the buttons never jump. */
function Step({ href, children }: { href?: string; children: string }) {
  return href ? (
    <Link href={href} scroll={false} className={cn(PILL, "hover:bg-foreground/10")}>
      {children}
    </Link>
  ) : (
    <span aria-hidden className={cn(PILL, "opacity-40")}>
      {children}
    </span>
  );
}
