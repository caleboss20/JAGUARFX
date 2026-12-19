"use client";
/**
 * The panel to the right of a student's trade: how it went, each rule beside what
 * the student did, what they wrote before it, and every figure about it.
 */
import type { ReactNode } from "react";
import { priceInR, type ReplayTrade } from "@/features/journal/replay-trade";
import { useLiveTick } from "@/features/market/live-store";
import { formatQuote } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Replies } from "../components/replies";
import { Result } from "../components/trade-list";
import { resultColour, rText } from "../components/words";
import { dayOrder, nthText } from "../results/day-order";
import type { OneTrade } from "../results/one-trade";
import { endedAt, lengthText, ruleRows, sessionText, tradeBefore } from "../results/trade-facts";
import { BREAK_TEXT, RECORD_TEXT, resultR } from "../rules/trade-rules";
import { useFurthest } from "./use-furthest";
import { VIEW_WORDS, type Viewer } from "./viewer";

export function TradeDetails({
  found,
  replay,
  now,
  viewer,
}: {
  found: OneTrade;
  replay: ReplayTrade | null;
  now: number;
  viewer: Viewer;
}) {
  const words = VIEW_WORDS[viewer];
  const { trade, task, breaks } = found;
  const record = !found.running && found.trade.record && RECORD_TEXT[found.trade.record];
  return (
    <div className="space-y-7 p-4 text-[13px]">
      <section>
        <p className="text-[24px] leading-none font-semibold tracking-tight [&_*]:text-[24px]">
          <HowItStands found={found} replay={replay} />
        </p>
        <p className={cn("mt-2 font-medium", breaks.length > 0 && "text-brand-ink")}>
          {breaks.length === 0 ? words.follows : brokenText(breaks.length)}
        </p>
        {record && <p className="text-muted mt-1 text-[12px]">{record}</p>}
        {breaks.includes("record") && (
          <p className="text-brand-ink mt-1 text-[12px]">{BREAK_TEXT.record}</p>
        )}
      </section>
      <Part title={words.rules}>
        <Rules found={found} setBy={words.set} />
      </Part>
      <Part title={words.wrote}>
        {task.questions.length > 0 && trade.replies?.length ? (
          <Replies questions={task.questions} replies={trade.replies} plain />
        ) : (
          <p className="text-muted mt-2">
            {task.questions.length > 0
              ? "Nothing yet."
              : "This assignment has no questions. You can add some when you set the next one."}
          </p>
        )}
      </Part>
      <Figures found={found} replay={replay} now={now} />
    </div>
  );
}

const Part = ({ title, children }: { title: string; children: ReactNode }) => (
  <section>
    <h2 className="text-[13px] font-semibold">{title}</h2>
    {children}
  </section>
);

/** The result, or where a running trade stands by the live price: never by the student's word. */
export function HowItStands({ found, replay }: { found: OneTrade; replay: ReplayTrade | null }) {
  if (!found.running) return <Result pct={found.trade.resultPct} r={resultR(found.trade)} />;
  return replay ? <RunningResult replay={replay} /> : <span className="text-muted">Open</span>;
}

function RunningResult({ replay }: { replay: ReplayTrade }) {
  const live = useLiveTick(replay.symbol)?.price;
  const price = replay.madeUp ? replay.madeUp.bars.at(-1)?.close : live;
  if (price === undefined) return <span className="text-muted">…</span>;
  const r = priceInR(replay, price);
  if (r === null) return <span className="tabular">{formatQuote(price)}</span>;
  return <span className={cn("tabular", resultColour(r))}>{rText(r, 2)}</span>;
}

/** Each rule the mentor set, beside what the student did. */
function Rules({ found, setBy }: { found: OneTrade; setBy: string }) {
  const { trade, task, breaks, all } = found;
  const sameTask = closedOf(all.filter((f) => f.task.id === task.id));
  const rows = ruleRows(trade, task, breaks, sameTask);
  if (rows.length === 0) return <p className="text-muted mt-2">This assignment has no rules.</p>;
  return (
    <ul className="tabular mt-3 space-y-3">
      {rows.map((row) => (
        <li key={row.rule}>
          <p className="flex justify-between gap-3">
            {row.name}
            {row.kept === null ? (
              <span className="text-muted shrink-0">Not known yet</span>
            ) : row.kept ? (
              <span className="shrink-0">Kept</span>
            ) : (
              <span className="text-brand-ink shrink-0 font-semibold">Broken</span>
            )}
          </p>
          <p className="text-muted mt-0.5 text-[12px]">
            {row.did}. {setBy}: {row.set}
          </p>
        </li>
      ))}
    </ul>
  );
}

type Fact = [name: string, value: ReactNode];

/** Every figure about the trade: the name on the left, the figure on the right. */
function Figures({
  found,
  replay,
  now,
}: {
  found: OneTrade;
  replay: ReplayTrade | null;
  now: number;
}) {
  const { trade, task, all } = found;
  const far = useFurthest(replay, now);
  const before = tradeBefore(closedOf(all), trade);
  const exit = replay?.exits[0]?.price ?? null;
  const ended = replay && endedAt({ ...replay, exit });
  const r = (n: number | undefined) =>
    far === undefined ? "…" : n === undefined ? "Not known" : `About ${rText(n)}`;
  const place = placesOf(found).get(trade.id);
  const ofTask = all.filter((f) => f.task.id === task.id);
  const level = (price: number | null, none: string) =>
    price === null ? none : formatQuote(price);
  const prices: Fact[] = replay
    ? [
        ["Entry", formatQuote(replay.entry)],
        ["Stop loss", level(replay.stop, "None")],
        ["Take profit", level(replay.target, "None")],
        ["Exit", level(exit, "Still open")],
        ...(ended ? [["How it ended", ended] as Fact] : []),
      ]
    : [];
  const risk: Fact[] = [
    ["Risked", trade.riskPct === null ? "Unknown, no stop" : `${trade.riskPct}%`],
    ["Aimed for", trade.reward === null ? "No target" : `1:${trade.reward}`],
    ["Best it stood at", r(far?.best)],
    ["Worst it stood at", r(far?.worst)],
  ];
  const time: Fact[] = [
    [
      found.running ? "Open for" : "Held for",
      lengthText((found.running ? now : found.trade.closedAt) - trade.openedAt),
    ],
    ["Session", sessionText(trade.openedAt)],
    ["Trade of the day", place ? `${nthText(place.nth)} of ${place.of}` : "Not known"],
    [
      "Trade before it",
      before ? (
        <>
          <Result pct={before.trade.resultPct} r={resultR(before.trade)} />,{" "}
          {lengthText(before.gapMs)} earlier
        </>
      ) : (
        "This is the first"
      ),
    ],
  ];
  const work: Fact[] = [
    ["Assignment", task.title],
    [
      "Trade for it",
      `${nthText(ofTask.findIndex((f) => f.trade.id === trade.id) + 1)}, ${task.trades} to make`,
    ],
    ["Strategy", trade.strategy ?? "Not named"],
  ];
  return (
    <>
      {prices.length > 0 && <Facts title="Prices" facts={prices} />}
      <Facts title="Risk" facts={risk} />
      <Facts title="Time" facts={time} />
      <Facts title="Class work" facts={work} />
    </>
  );
}

const Facts = ({ title, facts }: { title: string; facts: Fact[] }) => (
  <Part title={title}>
    <dl className="tabular mt-2.5 space-y-2">
      {facts.map(([name, value]) => (
        <div key={name} className="flex justify-between gap-4">
          <dt className="text-muted shrink-0">{name}</dt>
          <dd dir="auto" className="min-w-0 text-right font-medium break-words">
            {value}
          </dd>
        </div>
      ))}
    </dl>
  </Part>
);

/** Which trade of its day each one was, on the class's clock. */
export const placesOf = ({ all, task }: OneTrade) =>
  dayOrder(
    all.map((f) => f.trade),
    task.timeZone,
  );
const closedOf = (all: OneTrade["all"]) => all.flatMap((f) => (f.running ? [] : [f.trade]));
const brokenText = (n: number) => (n === 1 ? "Broke 1 of your rules" : `Broke ${n} of your rules`);
