/**
 * Trade checks on the server: part of the minute watcher (/api/watch). For
 * each account that changed since the last look:
 *   1. write down trades it sees open for the first time,
 *   2. write down trades it sees closed,
 *   3. once a closed trade's minutes are published, judge it (trade-checks.ts)
 *      and keep the verdict for good.
 *
 * The record lives in the table trade_checks: its owner can read it, and
 * nobody can write it from the app. The database functions (checks_fetch,
 * checks_save) answer only to the watcher's secret, hand over only the numbers
 * needed (never notes or tags), and never change a row already judged.
 *
 * Saved accounts are outside data: unreadable trades and markets Jaguar
 * doesn't list are skipped, and sizes are capped in the database.
 */
import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ClosedTrade } from "@/features/trade/paper-engine";
import { minutesOf } from "./minute-prices";
import {
  JUDGE_AFTER_MS,
  judgeTrade,
  readSeenTrade,
  seenRow,
  type SeenRow,
  type TradeCheck,
} from "./trade-checks";

/** Closed trades judged per minute, at most: each needs two or more minutes of prices. */
const MAX_JUDGED = 40;

type FetchedTrade = { open: boolean; known: TradeCheck | null; trade: unknown };
type Account = {
  user_id: string;
  key: string;
  updated_at: string;
  trades: FetchedTrade[];
  more: boolean;
};

export type CheckRunResult = { accounts: number; seen: number; judged: number };

/** One minute of trade checks. Never throws: the jobs after it must still run. */
export async function checkTradesOnServer(
  sb: SupabaseClient,
  secret: string,
  now: number,
  /** Stop starting new work after this time (ms). */
  deadline: number,
): Promise<CheckRunResult> {
  const result: CheckRunResult = { accounts: 0, seen: 0, judged: 0 };
  const { data, error } = await sb.rpc("checks_fetch", { secret });
  if (error || !Array.isArray(data)) return result;

  let budget = MAX_JUDGED;
  for (const account of data as Account[]) {
    if (Date.now() > deadline) break;
    try {
      const rows: SeenRow[] = [];
      const waiting: { t: ClosedTrade; known: TradeCheck | null }[] = [];
      const ids = new Set<string>(); // the same trade twice (damaged data) would make the save fail
      for (const { open, known, trade } of Array.isArray(account.trades) ? account.trades : []) {
        const t = readSeenTrade(trade, open);
        if (!t || ids.has(t.id)) continue;
        ids.add(t.id);
        if (open || !known || known.closed_at === null) {
          // A change between opening and closing is judged below, against `known`.
          rows.push(seenRow(t, open));
          result.seen++;
        }
        if (!open) waiting.push({ t, known });
      }
      // The sighting first, on its own: when the server saw it must not wait for prices.
      const later = waiting.length > 0 || account.more;
      const saved = await sb.rpc("checks_save", {
        secret,
        uid: account.user_id,
        k: account.key,
        looked: later ? null : account.updated_at,
        seen: rows,
      });
      if (saved.error) {
        // The database refused these rows: move past this version of the account,
        // so one odd account can't take up a place every minute.
        await sb.rpc("checks_save", {
          secret,
          uid: account.user_id,
          k: account.key,
          looked: account.updated_at,
          seen: [],
        });
        continue;
      }
      result.accounts++;
      if (!waiting.length) continue;

      const due = waiting.slice(0, budget);
      budget -= due.length;
      const judged = await Promise.all(
        due.map(async ({ t, known }) => {
          // Too soon for its prices, or already known to have changed: nothing to fetch.
          const early = judgeTrade(t, known, undefined, now);
          if (early?.result === "wrong" || now < t.closedAt + JUDGE_AFTER_MS)
            return early && seenRow(t, false, early);
          const verdict = judgeTrade(t, known, await minutesOf(t), now);
          return verdict && seenRow(t, false, verdict);
        }),
      );
      const done = judged.filter((r) => r !== null);
      result.judged += done.length;
      const allDone = done.length === waiting.length && !account.more;
      if (!done.length) continue;
      await sb.rpc("checks_save", {
        secret,
        uid: account.user_id,
        k: account.key,
        looked: allDone ? account.updated_at : null,
        seen: done,
      });
    } catch (e) {
      console.error("[checks] account skipped:", e instanceof Error ? e.message : e);
    }
  }
  return result;
}
