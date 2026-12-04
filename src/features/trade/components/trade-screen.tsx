"use client";
/**
 * Mounts the trading workspace only on tablet-sized screens and up (md, 768px+).
 *
 * The platform layout already shows "Open Jaguar on a tablet or laptop" below md and
 * hides the page with CSS; this makes sure phones never even MOUNT the
 * workspace, so they don't open the chart's WebSockets.
 *
 * Links like /trade?symbol=EUR_USD (search, journal) open that market. The
 * `key` starts the workspace fresh when a link picks a different market.
 */
import { useSearchParams } from "next/navigation";
import { useSyncExternalStore } from "react";
import { marketInfo } from "@/features/market/symbols";
import { TradeWorkspace } from "./trade-workspace";

const QUERY = "(min-width: 768px)"; // Tailwind's `md`

function subscribe(onChange: () => void) {
  const mql = window.matchMedia(QUERY);
  mql.addEventListener("change", onChange);
  return () => mql.removeEventListener("change", onChange);
}

export function TradeScreen() {
  // Server snapshot: assume desktop, so the server HTML has the workspace.
  const isDesktop = useSyncExternalStore(
    subscribe,
    () => window.matchMedia(QUERY).matches,
    () => true,
  );
  const params = useSearchParams();
  const linked = params.get("symbol") ?? undefined;
  const symbol = linked && marketInfo(linked) ? linked : undefined;
  // ?hunt=<match id>: "Hunt it" from a Hunt alert, the order ticket comes pre-filled.
  const hunt = params.get("hunt") ?? undefined;
  return isDesktop ? (
    <TradeWorkspace key={`${symbol}|${hunt}`} initialSymbol={symbol} huntMatchId={hunt} />
  ) : null;
}
