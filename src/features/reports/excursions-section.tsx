"use client";
/**
 * Reports: "How far your trades went" (best / worst point, MFE / MAE).
 * For your most recent trades with a stop, real candles from open to close
 * show the furthest price went your way and against you, in R.
 */
import { useEffect, useMemo, useState } from "react";
import { fetchKlines, klinesUrl } from "@/features/market/candles-client";
import { excursions, resultR, riskPerUnit, type Candle } from "@/features/journal/trade-story";
import { excursionSummary, type ReportTrade } from "./report-stats";

const MIN = 60_000;
const MAX_TRADES = 30;
type Row = [number, string, string, string, string, string];

async function candlesDuring(t: ReportTrade, signal: AbortSignal) {
  const span = t.closedAt - t.openedAt;
  const [interval, barMs] =
    span <= 16 * 60 * MIN
      ? ["1m", MIN]
      : span <= 10 * 1440 * MIN
        ? ["15m", 15 * MIN]
        : span <= 40 * 1440 * MIN
          ? ["1h", 60 * MIN]
          : ["4h", 240 * MIN];
  const rows = await fetchKlines<Row>(
    klinesUrl(t.symbol, interval, {
      limit: 1000,
      startTime: Math.floor(t.openedAt / barMs) * barMs,
      endTime: t.closedAt,
    }),
    signal,
  );
  const candles = rows.map((r): Candle => ({ time: r[0], high: +r[2], low: +r[3] }));
  return { candles, barMs };
}

const r = (n: number) => `${n >= 0 ? "+" : "−"}${Math.abs(n).toFixed(1)}R`;

export function ExcursionsSection({ trades }: { trades: ReportTrade[] }) {
  const recent = useMemo(
    () =>
      trades
        .filter((t) => riskPerUnit(t) > 0)
        .sort((a, b) => b.closedAt - a.closedAt)
        .slice(0, MAX_TRADES),
    [trades],
  );
  const key = recent.map((t) => t.id).join(",");
  const [rows, setRows] = useState<{
    key: string;
    list: { resultR: number; bestR: number; worstR: number }[];
  }>();

  useEffect(() => {
    if (!recent.length) return;
    const ctl = new AbortController();
    (async () => {
      const list: { resultR: number; bestR: number; worstR: number }[] = [];
      for (const t of recent) {
        try {
          const { candles, barMs } = await candlesDuring(t, ctl.signal);
          if (!candles.length) continue;
          // An entry outside the real price range means the prices don't match
          // this trade (a different feed, or old data): skip it, don't guess.
          const low = Math.min(...candles.map((c) => c.low));
          const high = Math.max(...candles.map((c) => c.high));
          if (t.entry < low * 0.995 || t.entry > high * 1.005) continue;
          const ex = excursions(t, candles, barMs);
          list.push({ resultR: resultR(t), bestR: ex.bestR, worstR: ex.worstR });
        } catch {
          if (ctl.signal.aborted) return;
        }
      }
      if (!ctl.signal.aborted) setRows({ key, list });
    })();
    return () => ctl.abort();
    // `key` stands for `recent`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  if (!recent.length) return null;
  const ready = rows?.key === key ? rows.list : null;
  const s = ready ? excursionSummary(ready) : null;
  const left = s ? s.winBest - s.winTaken : 0;

  return (
    <section className="mt-8">
      <h2 className="text-[17px] font-semibold tracking-tight">How far your trades went</h2>
      <p className="text-muted mt-0.5 mb-3 text-[12.5px]">
        The best and worst point of each trade while it was open, from real prices. Your last{" "}
        {recent.length} trade{recent.length === 1 ? "" : "s"} with a stop. 1R is what you risked.
      </p>
      {!s ? (
        <p className="border-border bg-surface text-muted rounded-xl border p-4 text-[13px]">
          {ready ? "Couldn't load the prices just now." : "Loading the prices for each trade..."}
        </p>
      ) : (
        <div className="grid gap-3 md:grid-cols-3">
          <Tile
            label="Your winners"
            value={s.winners ? `${r(s.winTaken)} of ${r(s.winBest)}` : "-"}
            text={
              !s.winners
                ? "No winning trades here yet."
                : left >= 0.5
                  ? `Price went ${r(s.winBest)} your way on average, and you took ${r(s.winTaken)}. You left about ${left.toFixed(1)}R on the table per winner: a further target or a trailing stop may fit you.`
                  : `You took most of the move: ${r(s.winTaken)} of the ${r(s.winBest)} price gave you on average.`
            }
          />
          <Tile
            label="Losers that were winning first"
            value={s.losers ? `${s.greenFirst} of ${s.losers}` : "-"}
            text={
              !s.losers
                ? "No losing trades here yet."
                : s.greenFirst
                  ? `${s.greenFirst} losing trade${s.greenFirst === 1 ? " was" : "s were"} up 1R or more before turning. Moving your stop to your entry at +1R would have saved ${s.greenFirst === 1 ? "it" : "them"}.`
                  : "None of your losers were up 1R first. When they lost, they lost from the start."
            }
          />
          <Tile
            label="Heat your winners took"
            value={s.winners ? r(s.winWorst) : "-"}
            text={
              !s.winners
                ? "No winning trades here yet."
                : s.winWorst > -0.5
                  ? `Your winners rarely went far against you (${r(s.winWorst)} on average). Your stops may be wider than they need to be.`
                  : `Your winners went ${r(s.winWorst)} against you on average before working. A tighter stop would have cut some of them.`
            }
          />
        </div>
      )}
    </section>
  );
}

function Tile({ label, value, text }: { label: string; value: string; text: string }) {
  return (
    <div className="border-border bg-surface rounded-xl border p-4">
      <p className="text-muted text-[12px]">{label}</p>
      <p className="mt-0.5 text-[20px] font-semibold tabular-nums">{value}</p>
      <p className="text-muted mt-1.5 text-[12.5px] leading-relaxed">{text}</p>
    </div>
  );
}
