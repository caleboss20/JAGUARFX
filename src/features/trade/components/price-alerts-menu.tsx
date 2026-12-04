"use client";
/**
 * The chart's "Alerts" button: set a price alert by typing a price (or by
 * clicking the chart), and see every alert, waiting and rung.
 *
 *   Price alerts
 *   [ 80,000.00 ] [Add alert]
 *   Rings when BTC/USD rises to 80,000.00 (0.42% above now)
 *   [ Note (optional) ]
 *   Or click the chart at a price
 *   ---- Waiting ----   BTC/USD rises to 80,000.00   0.42% away   [x]
 *   ---- Rung ----      ETH/USD fell to 3,000.00     2h ago   [Set again] [x]
 */
import { BellPlus, BellRing, MousePointerClick, RotateCcw, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useLiveTick } from "@/features/market/live-store";
import { marketInfo } from "@/features/market/symbols";
import { useNow } from "@/features/plan/use-now";
import { formatQuote, priceDecimals } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  addPriceAlert,
  clearRungAlerts,
  directionFor,
  rearmPriceAlert,
  removePriceAlert,
  usePriceAlerts,
  type PriceAlert,
} from "../price-alerts";
import { alertHref } from "./price-alert-watcher";

const nameOf = (symbol: string) => marketInfo(symbol)?.displayName ?? symbol;
const pct = (target: number, price: number) => (Math.abs(target - price) / price) * 100;

function ago(ms: number) {
  const m = Math.max(0, Math.round(ms / 60_000));
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 48) return `${h}h ago`;
  return `${Math.round(h / 24)} days ago`;
}

export function PriceAlertsMenu({
  symbol,
  price,
  onPickOnChart,
}: {
  symbol: string;
  /** Live price of the chart's market (undefined until the first tick). */
  price: number | undefined;
  /** Arm "click the chart to set an alert". */
  onPickOnChart: () => void;
}) {
  const alerts = usePriceAlerts();
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState("");
  const [note, setNote] = useState("");
  const [added, setAdded] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const waitingHere = alerts.filter((a) => !a.triggeredAt && a.symbol === symbol).length;

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("pointerdown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const target = Number(value.replace(/,/g, ""));
  const valid = Number.isFinite(target) && target > 0;
  const name = nameOf(symbol);

  function toggle() {
    if (!open) {
      // Start from the live price: nudge it a little to the level you want.
      setValue(price !== undefined ? price.toFixed(priceDecimals(price)) : "");
      setNote("");
      setAdded(null);
    }
    setOpen((o) => !o);
  }

  function add() {
    if (!valid || price === undefined) return;
    addPriceAlert(symbol, target, price, note);
    setAdded(
      `Alert set: ${name} ${directionFor(target, price) === "above" ? "rises to" : "falls to"} ${formatQuote(target)}`,
    );
    setNote("");
  }

  const waiting = alerts.filter((a) => !a.triggeredAt);
  const rung = alerts.filter((a) => a.triggeredAt).sort((a, b) => b.triggeredAt! - a.triggeredAt!);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-label="Price alerts"
        title="Price alerts: get a sound and a pop-up when the price gets to a level"
        className={cn(
          "relative grid size-7 place-items-center rounded-md transition-colors",
          open
            ? "bg-foreground text-background"
            : "text-muted hover:text-foreground hover:bg-foreground/5",
        )}
      >
        <BellPlus className="size-4" />
        {waitingHere > 0 && (
          <span className="bg-brand absolute -top-0.5 -right-0.5 grid h-3.5 min-w-3.5 place-items-center rounded-full px-0.5 text-[9px] leading-none font-bold text-white">
            {waitingHere}
          </span>
        )}
      </button>

      {open && (
        <div className="border-border bg-surface absolute top-full right-0 z-50 mt-2 w-80 rounded-lg border p-3 text-[12px] shadow-xl">
          <p className="font-semibold">Price alerts</p>
          <p className="text-muted mt-0.5 text-[11px] leading-snug">
            Pick a price. When {name} gets there you hear a sound and see a pop-up, so you
            don&apos;t have to stare at the chart.
          </p>

          <form
            className="mt-2.5 flex gap-1.5"
            onSubmit={(e) => {
              e.preventDefault();
              add();
            }}
          >
            <input
              value={value}
              onChange={(e) => {
                setValue(e.target.value);
                setAdded(null);
              }}
              inputMode="decimal"
              aria-label={`Alert price for ${name}`}
              className="border-border bg-surface focus:border-brand tabular h-8 min-w-0 flex-1 rounded-md border px-2 text-[13px] outline-none"
            />
            <button
              type="submit"
              disabled={!valid || price === undefined}
              className="bg-brand text-brand-foreground h-8 shrink-0 rounded-md px-3 text-xs font-semibold hover:opacity-90 disabled:opacity-40"
            >
              Add alert
            </button>
          </form>
          <p className="text-muted mt-1 min-h-4 text-[11px]">
            {added ? (
              <span className="text-foreground font-medium">{added}</span>
            ) : valid && price !== undefined ? (
              <>
                Rings when {name} {directionFor(target, price) === "above" ? "rises" : "falls"} to{" "}
                <span className="tabular">{formatQuote(target)}</span> (
                {pct(target, price).toFixed(2)}%{" "}
                {directionFor(target, price) === "above" ? "above" : "below"} now)
              </>
            ) : price === undefined ? (
              "Waiting for the live price..."
            ) : (
              "Type a price."
            )}
          </p>
          <input
            value={note}
            onChange={(e) => setNote(e.target.value.slice(0, 80))}
            placeholder="Note (optional), e.g. Retest of support"
            aria-label="Alert note"
            className="border-border bg-surface focus:border-brand mt-1.5 h-8 w-full rounded-md border px-2 text-xs outline-none"
          />
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              onPickOnChart();
            }}
            className="text-brand-ink mt-2 inline-flex items-center gap-1.5 text-[11px] font-semibold hover:underline"
          >
            <MousePointerClick className="size-3.5" /> Or click the chart at a price
          </button>

          <div className="border-border mt-3 border-t pt-2.5">
            <p className="text-muted text-[10.5px] font-semibold tracking-wide uppercase">
              Waiting ({waiting.length})
            </p>
            {waiting.length === 0 ? (
              <p className="text-muted mt-1 text-[11px]">No alerts yet.</p>
            ) : (
              <ul className="mt-1 max-h-40 space-y-0.5 overflow-y-auto">
                {waiting.map((a) => (
                  <WaitingRow key={a.id} alert={a} here={a.symbol === symbol} />
                ))}
              </ul>
            )}
          </div>

          {rung.length > 0 && <RungList rung={rung} onClose={() => setOpen(false)} />}

          <p className="text-muted border-border mt-3 border-t pt-2 text-[10.5px] leading-snug">
            Alerts ring while Jaguar is open in a tab, on any page. Sound and desktop pop-ups are
            set with the bell at the top.
          </p>
        </div>
      )}
    </div>
  );
}

function WaitingRow({ alert: a, here }: { alert: PriceAlert; here: boolean }) {
  const live = useLiveTick(a.symbol)?.price;
  return (
    <li className="hover:bg-foreground/[0.04] group flex items-center gap-2 rounded-md px-1.5 py-1">
      <BellRing className="text-brand size-3.5 shrink-0" />
      <div className="min-w-0 flex-1">
        <p className="truncate">
          <span className={cn(here && "font-semibold")}>{nameOf(a.symbol)}</span>{" "}
          {a.direction === "above" ? "rises to" : "falls to"}{" "}
          <span className="tabular font-medium">{formatQuote(a.price)}</span>
        </p>
        {(a.note || live !== undefined) && (
          <p className="text-muted truncate text-[10.5px]">
            {live !== undefined && `${pct(a.price, live).toFixed(2)}% away`}
            {live !== undefined && a.note && " · "}
            {a.note}
          </p>
        )}
      </div>
      <button
        type="button"
        onClick={() => removePriceAlert(a.id)}
        aria-label={`Delete alert ${nameOf(a.symbol)} ${formatQuote(a.price)}`}
        title="Delete alert"
        className="text-muted hover:text-foreground grid size-6 shrink-0 place-items-center rounded"
      >
        <X className="size-3.5" />
      </button>
    </li>
  );
}

function RungList({ rung, onClose }: { rung: PriceAlert[]; onClose: () => void }) {
  const now = useNow();
  return (
    <div className="border-border mt-2.5 border-t pt-2.5">
      <div className="flex items-center justify-between">
        <p className="text-muted text-[10.5px] font-semibold tracking-wide uppercase">
          Rung ({rung.length})
        </p>
        <button
          type="button"
          onClick={clearRungAlerts}
          className="text-muted hover:text-foreground text-[11px] font-medium"
        >
          Clear
        </button>
      </div>
      <ul className="mt-1 max-h-32 space-y-0.5 overflow-y-auto">
        {rung.map((a) => (
          <RungRow key={a.id} alert={a} now={now} onClose={onClose} />
        ))}
      </ul>
    </div>
  );
}

function RungRow({
  alert: a,
  now,
  onClose,
}: {
  alert: PriceAlert;
  now: number;
  onClose: () => void;
}) {
  const live = useLiveTick(a.symbol)?.price;
  return (
    <li className="hover:bg-foreground/[0.04] flex items-center gap-2 rounded-md px-1.5 py-1">
      <div className="min-w-0 flex-1">
        <Link
          href={alertHref(a.symbol)}
          onClick={onClose}
          className="block truncate hover:underline"
        >
          {nameOf(a.symbol)} {a.direction === "above" ? "rose to" : "fell to"}{" "}
          <span className="tabular font-medium">{formatQuote(a.price)}</span>
        </Link>
        <p className="text-muted truncate text-[10.5px]">
          {now ? ago(now - a.triggeredAt!) : ""}
          {a.note && ` · ${a.note}`}
        </p>
      </div>
      <button
        type="button"
        onClick={() => live !== undefined && rearmPriceAlert(a.id, live)}
        disabled={live === undefined}
        aria-label="Set this alert again"
        title="Set again (same price)"
        className="text-muted hover:text-foreground grid size-6 shrink-0 place-items-center rounded disabled:opacity-40"
      >
        <RotateCcw className="size-3.5" />
      </button>
      <button
        type="button"
        onClick={() => removePriceAlert(a.id)}
        aria-label="Delete alert"
        title="Delete"
        className="text-muted hover:text-foreground grid size-6 shrink-0 place-items-center rounded"
      >
        <X className="size-3.5" />
      </button>
    </li>
  );
}
