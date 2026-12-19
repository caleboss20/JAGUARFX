"use client";
/**
 * The panel under a student's trade, as on the Trade page: a strip that is always
 * there, and above it a table of their trades in this class. Click the strip to open
 * or fold it, drag its top edge to make it taller. It stays as the mentor left it.
 */
import { ChevronUp } from "lucide-react";
import { useState } from "react";
import { ResizeEdge } from "@/components/resize-edge";
import { useLocalPref } from "@/features/trade/use-local-pref";
import { cn } from "@/lib/utils";
import { DataTable } from "../components/data-table";
import { Result } from "../components/trade-list";
import { clockTime, shortDay } from "../components/words";
import { nthText } from "../results/day-order";
import type { OneTrade } from "../results/one-trade";
import { lengthText, sessionText } from "../results/trade-facts";
import { marketName } from "../rules/class-rules";
import { BREAK_TEXT, resultR } from "../rules/trade-rules";
import { placesOf } from "./trade-details";
import { VIEW_WORDS, type Viewer } from "./viewer";

const STRIP_HEIGHT = 36;
const FIRST_HEIGHT = 260;
/** The chart always keeps the rest. */
const MOST_OF_WINDOW = 0.7;

export function TradesDrawer({
  found,
  hrefOf,
  viewer,
}: {
  found: OneTrade;
  hrefOf: (tradeId: string) => string;
  viewer: Viewer;
}) {
  const words = VIEW_WORDS[viewer];
  const [open, setOpen] = useLocalPref<boolean>("jaguar-review-trades-open", false);
  const [height, setHeight] = useLocalPref<number>("jaguar-review-trades-height", FIRST_HEIGHT);
  return (
    <section
      aria-label={words.allLong}
      className="border-border bg-background relative flex shrink-0 flex-col border-t"
      // A height dragged on a taller screen must not push the chart off this one.
      style={{ height: open ? `min(${height}px, ${MOST_OF_WINDOW * 100}vh)` : STRIP_HEIGHT }}
    >
      <ResizeEdge
        label="Resize the trades panel"
        onResize={setHeight}
        getMaxHeight={() => window.innerHeight * MOST_OF_WINDOW}
        onStart={() => !open && setOpen(true)}
      />
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="hover:bg-foreground/5 flex shrink-0 items-center gap-2 px-4 text-[12px] font-medium transition-colors"
        style={{ height: STRIP_HEIGHT - 1 }}
      >
        {words.all}
        <span className="text-muted tabular font-normal">{found.count}</span>
        <ChevronUp
          aria-hidden
          className={cn("text-muted ml-auto size-4 transition-transform", open && "rotate-180")}
        />
      </button>
      {open && (
        <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-3">
          <Trades found={found} hrefOf={hrefOf} label={words.allLong} />
        </div>
      )}
    </section>
  );
}

const TRADES_SHOWN = 20;
const TRADES_MORE = 50;

/** The latest first, to jump to any of them. */
function Trades({
  found,
  hrefOf,
  label,
}: {
  found: OneTrade;
  hrefOf: (tradeId: string) => string;
  label: string;
}) {
  const [shown, setShown] = useState(TRADES_SHOWN);
  const latest = [...found.all].reverse();
  const places = placesOf(found);
  return (
    <>
      <DataTable
        dense
        label={label}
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
          className="mt-3 ml-2.5 text-[12.5px] font-semibold underline underline-offset-2"
        >
          Show {Math.min(TRADES_MORE, latest.length - shown)} more of {latest.length}
        </button>
      )}
    </>
  );
}
