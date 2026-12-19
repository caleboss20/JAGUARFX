"use client";
/**
 * The panel to the right of a trade: how it went, each rule beside what the student
 * did, what they wrote before it, and every figure about it.
 *
 * Laid out like a trading platform's order panel (the founder, 19 Dec 2026: the first
 * version "is not professional enough"): a summary card with the result, a status tag
 * and three quick figures; then cards with a small heading each; rules as rows with a
 * tag; prices as a grid. Amber marks a broken rule, never a loss.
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
  talk,
}: {
  found: OneTrade;
  replay: ReplayTrade | null;
  now: number;
  viewer: Viewer;
  talk?: ReactNode;
}) {
  const words = VIEW_WORDS[viewer];
  const { trade, task, breaks } = found;
  const record = !found.running && found.trade.record && RECORD_TEXT[found.trade.record];
  const quick: Fact[] = [
    ["Risked", trade.riskPct === null ? "No stop" : `${trade.riskPct}%`],
    ["Aimed for", trade.reward === null ? "No target" : `1:${trade.reward}`],
    [
      found.running ? "Open for" : "Held for",
      lengthText((found.running ? now : found.trade.closedAt) - trade.openedAt),
    ],
  ];
  return (
    <div className="space-y-3 p-3 text-[13px]">
      <section className={CARD}>
        <p className="text-muted text-[11.5px] font-medium">
          {found.running ? "Where it stands now" : "Result"}
        </p>
        <p className="mt-1 text-[30px] leading-none font-semibold tracking-tight [&_*]:text-[30px]">
          <HowItStands found={found} replay={replay} />
        </p>
        <p className="mt-3">
          {breaks.length === 0 ? (
            <Tag>{words.follows}</Tag>
          ) : (
            <Tag tone="broken">{brokenText(breaks.length, viewer)}</Tag>
          )}
        </p>
        {record && <p className="text-muted mt-2 text-[12px]">{record}</p>}
        {breaks.includes("record") && (
          <p className="text-brand-ink mt-1 text-[12px]">{BREAK_TEXT.record}</p>
        )}
        <dl className="border-border mt-4 grid grid-cols-3 gap-2 border-t pt-3">
          {quick.map(([name, value]) => (
            <div key={name} className="min-w-0">
              <dt className="text-muted text-[11px]">{name}</dt>
              <dd className="tabular mt-0.5 truncate text-[13px] font-semibold">{value}</dd>
            </div>
          ))}
        </dl>
      </section>
      {talk}
      <Part title={words.rules}>
        <Rules found={found} setBy={words.set} />
      </Part>
      <Part title={words.wrote}>
        {task.questions.length > 0 && trade.replies?.length ? (
          <Replies questions={task.questions} replies={trade.replies} plain />
        ) : (
          <p className="text-muted text-[12.5px]">
            {task.questions.length > 0
              ? "Nothing written yet."
              : "This assignment asks no questions before a trade."}
          </p>
        )}
      </Part>
      <Figures found={found} replay={replay} now={now} />
    </div>
  );
}

/** Every part of the panel is one of these: a soft card, no border, no shadow. */
const CARD = "bg-surface-raised rounded-xl p-4";

/** A small rounded label. Amber for a broken rule; plain otherwise. */
const Tag = ({
  children,
  tone = "plain",
}: {
  children: ReactNode;
  tone?: "plain" | "broken" | "unknown";
}) => (
  <span
    className={cn(
      "inline-flex items-center rounded-full px-2.5 py-0.5 text-[11.5px] font-semibold whitespace-nowrap",
      tone === "broken" && "bg-brand/15 text-brand-ink",
      tone === "plain" && "bg-foreground/[0.07] text-foreground",
      tone === "unknown" && "text-muted border-border border",
    )}
  >
    {children}
  </span>
);

const Part = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className={CARD}>
    <h2 className="text-muted mb-3 text-[11px] font-semibold tracking-wide uppercase">{title}</h2>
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
  if (rows.length === 0)
    return <p className="text-muted text-[12.5px]">This assignment has no rules.</p>;
  return (
    <ul className="tabular space-y-3.5">
      {rows.map((row) => (
        <li key={row.rule}>
          <p className="flex items-center justify-between gap-3">
            <span className="font-medium">{row.name}</span>
            {row.kept === null ? (
              <Tag tone="unknown">Not known yet</Tag>
            ) : row.kept ? (
              <Tag>Kept</Tag>
            ) : (
              <Tag tone="broken">Broken</Tag>
            )}
          </p>
          <p className="text-muted mt-1 text-[12px] leading-snug">
            {row.did} · {setBy}: {row.set}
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
    ["Best it stood at", r(far?.best)],
    ["Worst it stood at", r(far?.worst)],
  ];
  const time: Fact[] = [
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
      {prices.length > 0 && (
        <Part title="Prices">
          <dl className="grid grid-cols-2 gap-2">
            {prices.slice(0, 4).map(([name, value]) => (
              <div key={name} className="bg-background rounded-lg px-3 py-2">
                <dt className="text-muted text-[11px]">{name}</dt>
                <dd className="tabular mt-0.5 text-[13.5px] font-semibold">{value}</dd>
              </div>
            ))}
          </dl>
          {ended && <p className="text-muted mt-2.5 text-[12px]">{ended}</p>}
        </Part>
      )}
      <Facts title="How far it went" facts={risk} />
      <Facts title="When" facts={time} />
      <Facts title="Class work" facts={work} />
    </>
  );
}

const Facts = ({ title, facts }: { title: string; facts: Fact[] }) => (
  <Part title={title}>
    <dl className="tabular space-y-2">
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
const brokenText = (n: number, viewer: Viewer) =>
  `Broke ${n} ${viewer === "student" ? "of your mentor's" : "of your"} ${n === 1 ? "rule" : "rules"}`;
