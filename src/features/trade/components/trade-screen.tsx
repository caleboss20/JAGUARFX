"use client";
/**
 * Picks what the Trade page shows for the screen size:
 *   - desktop (lg, 1024px+): the trading workspace
 *   - phones and tablets:    <DesktopOnlyNotice />
 *
 * CSS hides the wrong one immediately (no flash), and the workspace is only
 * MOUNTED on desktop, so phones never open the chart's WebSockets.
 */
import { useSyncExternalStore } from "react";
import { DesktopOnlyNotice } from "./desktop-only-notice";
import { TradeWorkspace } from "./trade-workspace";

const QUERY = "(min-width: 1024px)"; // Tailwind's `lg`

function subscribe(onChange: () => void) {
  const mql = window.matchMedia(QUERY);
  mql.addEventListener("change", onChange);
  return () => mql.removeEventListener("change", onChange);
}

export function TradeScreen() {
  // Server snapshot: assume desktop, so the server HTML has the workspace
  // (CSS keeps it hidden on small screens until this re-checks in the browser).
  const isDesktop = useSyncExternalStore(
    subscribe,
    () => window.matchMedia(QUERY).matches,
    () => true,
  );

  return (
    <>
      <div className="hidden lg:block">{isDesktop && <TradeWorkspace />}</div>
      <div className="lg:hidden">
        <DesktopOnlyNotice />
      </div>
    </>
  );
}
