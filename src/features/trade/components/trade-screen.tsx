"use client";
/**
 * Mounts the trading workspace only on laptop / desktop screens (lg, 1024px+).
 *
 * The platform layout already shows "Open Jaguar on your laptop" below lg and
 * hides the page with CSS; this makes sure phones never even MOUNT the
 * workspace, so they don't open the chart's WebSockets.
 */
import { useSyncExternalStore } from "react";
import { TradeWorkspace } from "./trade-workspace";

const QUERY = "(min-width: 1024px)"; // Tailwind's `lg`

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
  return isDesktop ? <TradeWorkspace /> : null;
}
