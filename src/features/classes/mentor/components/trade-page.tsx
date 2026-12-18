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
 * "Full screen" gives the chart the whole window. It is the same page with other
 * classes, never a second one, so the chart keeps its place, its zoom and a
 * replay that is playing.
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
import { SOFT_CARD } from "../../shared/components/figures";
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

export function TradePage({
  found,
  now,
  example,
  hrefOf,
}: {
  found: OneTrade;
  now: number;
  example: boolean;
  hrefOf: (tradeId: string) => string;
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
  const [full, setFull] = useState(false);
  const [details, setDetails] = useState(true);
  useEffect(() => {
    if (!full) return;
    const leave = (e: KeyboardEvent) => {
      // A menu of the chart that closes on Escape keeps the key to itself.
      if (e.key === "Escape" && !e.defaultPrevented) setFull(false);
    };
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", leave);
    return () => {
      document.body.style.overflow = before;
      window.removeEventListener("keydown", leave);
    };
  }, [full]);
  // A new answer from the database is a new copy of the same trade: only what's in it counts.
  const facts = JSON.stringify(trade);
  const replay = useMemo(() => {
    const same = JSON.parse(facts) as typeof trade;
    return example ? exampleReplay(same, openedPageAt) : replayOfClassTrade(same);
  }, [facts, example, openedPageAt]);

  return (
    <div
      className={
        full
          ? "bg-background fixed inset-0 z-50 flex flex-col gap-3 px-5 py-3"
          : "@container space-y-5"
      }
    >
      <header
        className={cn(
          "flex items-center justify-between",
          full ? "shrink-0 gap-4" : "flex-wrap gap-5",
        )}
      >
        <div className="flex min-w-0 items-center gap-4">
          <Face student={student} className={full ? "size-8 text-[11px]" : "size-14 text-[17px]"} />
          <div className={cn("min-w-0", full && "flex items-baseline gap-3")}>
            <h1
              dir="auto"
              className={cn(
                "font-display truncate leading-tight font-semibold tracking-tight",
                full ? "text-[17px]" : "text-[28px]",
              )}
            >
              {student.name}
            </h1>
            <p className="text-muted tabular mt-0.5 text-[14px]">
              {trade.side === "buy" ? "Buy" : "Sell"} {marketName(trade.symbol)},{" "}
              {found.running
                ? `opened ${sinceText(trade.openedAt, now)}`
                : `${shortDay(trade.openedAt)}, ${clockTime(trade.openedAt)} to ${clockTime(found.trade.closedAt)}`}
            </p>
          </div>
        </div>
        <p className={cn("shrink-0 text-right", full && "flex items-baseline gap-2.5")}>
          <span
            className={cn(
              "block leading-none font-semibold",
              full ? "text-[18px] [&>span]:text-[18px]" : "text-[26px] [&>span]:text-[26px]",
            )}
          >
            {found.running ? (
              replay && <RunningResult replay={replay} />
            ) : (
              <Result pct={found.trade.resultPct} r={resultR(found.trade)} />
            )}
          </span>
          <span className={cn("text-muted block text-[12.5px]", !full && "mt-1.5")}>
            {found.running ? "right now, still open" : "result"}
          </span>
        </p>
      </header>

      <div className={full ? "flex min-h-0 flex-1 gap-3" : "space-y-5"}>
        <section
          aria-label="Chart"
          className={cn(SOFT_CARD, "min-w-0", full ? "flex flex-1 flex-col p-3" : "p-5")}
        >
          {replay ? (
            <>
              <div
                className={cn(
                  "flex flex-wrap items-center justify-between gap-3",
                  full ? "mb-3" : "mb-4",
                )}
              >
                {replay.madeUp ? (
                  <p className="text-muted text-[12.5px]">
                    An example: the trade and its candles are made up.
                  </p>
                ) : (
                  <div className="bg-surface-raised flex rounded-full p-1">
                    {TIMEFRAMES.map((t) => {
                      const fits = fitsTimeframe(lasted, t);
                      return (
                        <button
                          key={t.api}
                          type="button"
                          disabled={!fits}
                          title={
                            fits ? undefined : "This trade ran too long for candles this small"
                          }
                          aria-pressed={timeframe === t.api}
                          onClick={() => setPicked(t.api)}
                          className={cn(
                            "rounded-full px-3.5 py-1.5 text-[12.5px] font-medium transition-colors disabled:opacity-40",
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
                <div className="flex items-center gap-2">
                  {full && (
                    <ChartButton onClick={() => setDetails(!details)}>
                      {details ? "Hide details" : "Show details"}
                    </ChartButton>
                  )}
                  <ChartButton onClick={() => setFull(!full)}>
                    {full ? "Exit full screen" : "Full screen"}
                  </ChartButton>
                </div>
              </div>
              <div className={cn(full && "min-h-0 flex-1")}>
                <ReplayChart
                  // Another trade, or one that just closed, starts its own replay.
                  key={`${trade.id} ${found.running}`}
                  trade={replay}
                  drawings={NO_DRAWINGS}
                  view="setup"
                  timeframe={timeframe}
                  whose="their"
                  fill={full}
                />
              </div>
            </>
          ) : (
            <p className="text-muted py-16 text-center text-[13.5px]">
              This trade came without its prices, so it can&apos;t be drawn.
            </p>
          )}
        </section>

        {(!full || details) && (
          <div
            className={
              full ? cn(SOFT_CARD, "w-[320px] shrink-0 space-y-7 overflow-y-auto p-5") : "space-y-5"
            }
          >
            <section className={full ? undefined : cn(SOFT_CARD, "p-6")}>
              <h2 className="text-[15px] font-semibold">The trade</h2>
              <Facts found={found} replay={replay} now={now} narrow={full} />
            </section>
            <section className={full ? undefined : cn(SOFT_CARD, "p-6")}>
              <h2 className="text-[15px] font-semibold">
                {breaks.length === 0 ? "Follows your rules" : brokenText(breaks.length)}
              </h2>
              {!found.running && found.trade.record && RECORD_TEXT[found.trade.record] && (
                <p className="text-muted mt-1 text-[12.5px]">{RECORD_TEXT[found.trade.record]}</p>
              )}
              {breaks.includes("record") && (
                <p className="text-brand-ink mt-1 text-[13px] font-medium">{BREAK_TEXT.record}</p>
              )}
              <Rules found={found} narrow={full} />
            </section>
            <section className={full ? undefined : cn(SOFT_CARD, "p-6")}>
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
            {!full && (
              <section className={cn(SOFT_CARD, "p-6")}>
                <h2 className="text-[15px] font-semibold">All their trades in this class</h2>
                <AllTrades found={found} hrefOf={hrefOf} />
              </section>
            )}
          </div>
        )}
      </div>

      {found.count > 1 && (
        <nav aria-label="Other trades" className="flex shrink-0 items-center justify-between gap-4">
          <Step href={found.earlier && hrefOf(found.earlier)}>Earlier trade</Step>
          <span className="text-muted tabular text-[13px]">
            Trade {found.place} of {found.count}
          </span>
          <Step href={found.later && hrefOf(found.later)}>Later trade</Step>
        </nav>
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
  narrow,
}: {
  found: OneTrade;
  replay: ReplayTrade | null;
  now: number;
  narrow: boolean;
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
    <dl
      className={cn(
        "tabular mt-4 grid gap-x-6 gap-y-5",
        narrow ? "grid-cols-2" : "grid-cols-2 @2xl:grid-cols-4",
      )}
    >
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
function Rules({ found, narrow }: { found: OneTrade; narrow: boolean }) {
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
  if (narrow)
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
  return (
    <div className="mt-4">
      <DataTable
        label="Your rules and what they did"
        columns={[
          { name: "Rule" },
          { name: "You set" },
          { name: "They did" },
          { name: "If broken" },
          { name: "This trade", right: true },
        ]}
        rows={rows.map((row) => ({
          id: row.rule,
          cells: [
            <span key="name" className="font-medium">
              {row.name}
            </span>,
            row.set,
            row.did,
            <span key="strict" className="text-muted">
              {row.mustFollow || row.rule === "market" ? "Never counts" : "Marked"}
            </span>,
            verdict(row.kept),
          ],
        }))}
      />
    </div>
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

function ChartButton({ onClick, children }: { onClick: () => void; children: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="bg-surface-raised hover:bg-foreground/10 rounded-full px-4 py-2 text-[12.5px] font-semibold transition-colors"
    >
      {children}
    </button>
  );
}

/** A step that leads nowhere stays in its place, faded, so the buttons never jump. */
function Step({ href, children }: { href?: string; children: string }) {
  const look = "rounded-full px-4 py-2 text-[13px] font-semibold";
  return href ? (
    <Link
      href={href}
      scroll={false}
      className={cn(look, "bg-surface-raised hover:bg-foreground/10 transition-colors")}
    >
      {children}
    </Link>
  ) : (
    <span aria-hidden className={cn(look, "bg-surface-raised opacity-40")}>
      {children}
    </span>
  );
}
