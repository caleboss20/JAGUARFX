/** Fetches the candles around a past moment for a chart assignment (browser side). */
import { toBars } from "@/features/charting/bars";
import { fetchKlines, klinesUrl } from "@/features/market/candles-client";
import {
  CANDLES_BEFORE,
  CHART_INTERVALS,
  momentFrom,
  type ChartInterval,
  type ChartMoment,
} from "../shared/rules/chart-task";

const DAY = 86_400_000;
/** Forex closes at weekends, so the candles after a Friday need some days more. */
const WEEKEND_ROOM = 4 * DAY;
/** After this the mentor gets a message and can try again, rather than a page that waits forever. */
const LONGEST_WAIT = 20_000;

/** null when the market has too few candles there; throws when prices can't be reached. */
export async function loadMoment(
  symbol: string,
  interval: ChartInterval,
  at: number,
  after: number,
  now = Date.now(),
): Promise<ChartMoment | null> {
  const { ms } = CHART_INTERVALS[interval];
  const signal = AbortSignal.timeout(LONGEST_WAIT);
  const end = Math.min(now, at + after * ms * 2 + WEEKEND_ROOM);
  // One more on each side: the candle open at that moment can arrive with either.
  const [before, later] = await Promise.all([
    fetchKlines(klinesUrl(symbol, interval, { limit: CANDLES_BEFORE + 1, endTime: at }), signal),
    fetchKlines(
      klinesUrl(symbol, interval, { limit: after + 1, startTime: at - ms, endTime: end }),
      signal,
    ),
  ]);
  const { bars } = toBars([...before, ...later], now);
  // A candle still moving now would differ from what it becomes.
  const closed = bars.filter((b) => b.time + ms <= now);
  return momentFrom(closed, interval, at, after, true);
}

/** Somewhere in the history this timeframe has, with room for what comes next. */
export function randomMoment(interval: ChartInterval, after: number, now: number): number {
  const { ms, daysBack } = CHART_INTERVALS[interval];
  const latest = now - after * ms * 2 - WEEKEND_ROOM;
  const oldest = now - daysBack * DAY + CANDLES_BEFORE * ms;
  return latest - Math.random() * Math.max(0, latest - oldest);
}
