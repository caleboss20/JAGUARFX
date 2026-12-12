"use client";
/**
 * Keeps practice trades honest when Jaguar wasn't watching: on opening the
 * app, coming back to the tab, reconnecting, and once a minute, it replays
 * the candles missed for open trades and pending orders (paper-engine
 * catchUpMissed). Renders nothing.
 */
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { EngineToasts } from "./engine-toasts";
import { fetchKlines, klinesUrl } from "@/features/market/candles-client";
import { isForex } from "@/features/market/symbols";
import {
  announceClosedWhileAway,
  catchUpMissed,
  repairLateExits,
  setCatchUpRunner,
} from "../paper-engine";
import { useAccount } from "@/features/auth/auth-store";
import { pullNow, runCloudSync } from "@/features/cloud/cloud-sync";
import type { MidCandle } from "../catch-up";
import { toBar } from "@/features/charting/bars";

type Row = [number, string, string, string, string, string];
const MIN = 60_000;

/** Candles from `from` to `to`: 1-minute for short gaps, bigger ones for long absences. */
async function missedCandles(symbol: string, from: number, to: number, fine?: boolean) {
  const gap = to - from;
  // After a slow connection: 1-second candles for crypto (Binance has them), so a
  // stop and a target touched a few seconds apart are replayed in the right order.
  const [interval, barMs] =
    fine && !isForex(symbol) && gap <= 30 * MIN
      ? ["1s", 1000]
      : gap <= 16 * 60 * MIN
        ? ["1m", MIN]
        : gap <= 10 * 1440 * MIN
          ? ["15m", 15 * MIN]
          : ["1h", 60 * MIN];
  // Start at the candle that contains `from`; catch-up skips any that began before it.
  let start = Math.floor(from / barMs) * barMs;
  const candles: MidCandle[] = [];
  for (let page = 0; page < 30 && start < to; page++) {
    const rows = await fetchKlines<Row>(
      klinesUrl(symbol, interval, { limit: 1000, startTime: start, endTime: to }),
    );
    const fresh = rows.filter((r) => r[0] >= start);
    if (!fresh.length) break;
    // Outside data: a candle with a missing, zero or impossible price is left out
    // (toBar, the chart's own check), so it can never close a trade.
    for (const r of fresh) {
      const bar = toBar(r);
      if (bar)
        candles.push({
          time: bar.time,
          open: bar.open,
          high: bar.high,
          low: bar.low,
          close: bar.close,
        });
    }
    start = fresh[fresh.length - 1][0] + barMs;
    if (fresh.length < 1000) break;
  }
  return { candles, barMs };
}

export function MissedPrices() {
  const running = useRef(false);
  const account = useAccount();

  // Cloud save for logged-in accounts (cloud-sync.ts); guests stay in this browser.
  useEffect(() => {
    if (account === undefined) return;
    runCloudSync(account?.id ?? null);
    announceClosedWhileAway();
  }, [account]);

  useEffect(() => {
    const run = () => {
      if (running.current || document.visibilityState !== "visible") return;
      running.current = true;
      // Newer data from the account first (the server may have closed trades),
      // then replay any prices still missed.
      void pullNow()
        .then((reloading) => (reloading ? undefined : catchUpMissed(missedCandles)))
        .then(() => repairLateExits(missedCandles))
        .finally(() => {
          running.current = false;
        });
    };
    // Live prices wait for this after a gap (see paper-engine waitingForCatchUp).
    setCatchUpRunner(() => {
      if (running.current) return;
      running.current = true;
      void catchUpMissed(missedCandles).finally(() => {
        running.current = false;
      });
    });
    run();
    const id = window.setInterval(run, MIN);
    document.addEventListener("visibilitychange", run);
    window.addEventListener("online", run);
    return () => {
      setCatchUpRunner(null);
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", run);
      window.removeEventListener("online", run);
    };
  }, []);
  return null;
}

/** Trade messages on every page (the Trade screen shows its own, placed by the chart). */
export function ToastsOffTrade() {
  const onTrade = usePathname().startsWith("/trade");
  return onTrade ? null : <EngineToasts orderPanelOpen={false} />;
}
