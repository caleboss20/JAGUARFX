"use client";
/**
 * The "Indicators" tab of the bell menu: set an alert for the chart's market
 * ("RSI falls below 30 on the 1 hour chart"), and see every one you have.
 *
 * The rules and words are in indicator-alerts.ts; this is only the form and
 * the list. It says plainly when an alert rings (at the candle's close) and
 * where (this tab, and your phone if phone alerts are on).
 */
import Link from "next/link";
import { useState } from "react";
import { intervalSpec, marketInfo } from "@/features/market/symbols";
import { cn } from "@/lib/utils";
import {
  ALERT_INTERVALS,
  alertChart,
  indicatorAlertHref,
  isWaiting,
  MAX_INDICATOR_ALERTS,
  RULE_STARTS,
  ruleProblem,
  ruleWords,
  type IndicatorAlert,
  type IndicatorRule,
} from "../indicator-alerts";
import {
  addIndicatorAlert,
  rearmIndicatorAlert,
  removeIndicatorAlert,
  useIndicatorAlerts,
} from "../use-indicator-alerts";

const FIELD =
  "border-border bg-surface focus:border-brand h-8 w-full rounded-md border px-2 text-[12.5px] outline-none";
/** The timeframe offered first when the chart's own can't be used. */
const USUAL_INTERVAL = "1h";

/** What each rule means, for someone new to it. */
const MEANING: Record<IndicatorRule["kind"], string> = {
  rsi: "RSI measures how fast price has been moving, from 0 to 100. Many traders watch 30 (fell hard) and 70 (rose hard).",
  "price-ema":
    "The EMA is the average price, with more weight on recent candles. Crossing it can mean the trend is changing.",
  "ema-cross":
    "A fast average crossing a slow one is a common sign of a new trend. It comes late, after the move has started.",
  macd: "MACD compares two averages. It crosses its signal line when the move gains or loses strength.",
};

const levelWords = (interval: string) => intervalSpec(interval)?.label ?? interval;

export function IndicatorAlertsPanel({
  symbol,
  interval,
  onClose,
}: {
  symbol: string;
  /** The chart's timeframe: the form starts on it when alerts offer it. */
  interval: string;
  onClose: () => void;
}) {
  const alerts = useIndicatorAlerts();
  const [rule, setRule] = useState<IndicatorRule>(RULE_STARTS[0].rule);
  const [tf, setTf] = useState<string>(
    (ALERT_INTERVALS as readonly string[]).includes(interval) ? interval : USUAL_INTERVAL,
  );
  const [repeat, setRepeat] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const name = marketInfo(symbol)?.displayName ?? symbol;
  const problem = ruleProblem(rule);

  const edit = (next: IndicatorRule) => {
    setRule(next);
    setNote(null);
  };

  function add() {
    if (problem) return;
    setNote(
      addIndicatorAlert(symbol, tf, rule, repeat)
        ? `Alert set: ${ruleWords(rule)}, ${name} ${levelWords(tf)}.`
        : `You have ${MAX_INDICATOR_ALERTS} indicator alerts, the most Jaguar can watch. Delete one first.`,
    );
  }

  return (
    <div>
      <p className="text-muted mt-0.5 text-[11px] leading-snug">
        Jaguar checks {name} for you each time a candle closes, and tells you when this happens.
      </p>
      <form
        className="mt-2.5 space-y-1.5"
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
      >
        <select
          aria-label="What to watch"
          value={rule.kind}
          onChange={(e) => edit(RULE_STARTS.find((r) => r.rule.kind === e.target.value)!.rule)}
          className={FIELD}
        >
          {RULE_STARTS.map((r) => (
            <option key={r.rule.kind} value={r.rule.kind}>
              {r.label}
            </option>
          ))}
        </select>
        <div className="grid grid-cols-2 gap-1.5">
          <label>
            <span className="text-muted text-[10.5px]">Direction</span>
            <select
              value={rule.cross}
              onChange={(e) => edit({ ...rule, cross: e.target.value as IndicatorRule["cross"] })}
              className={FIELD}
            >
              <option value="above">Crosses above</option>
              <option value="below">Crosses below</option>
            </select>
          </label>
          <label>
            <span className="text-muted text-[10.5px]">Timeframe</span>
            <select
              value={tf}
              onChange={(e) => {
                setTf(e.target.value);
                setNote(null);
              }}
              className={FIELD}
            >
              {ALERT_INTERVALS.map((i) => (
                <option key={i} value={i}>
                  {levelWords(i)}
                </option>
              ))}
            </select>
          </label>
          {rule.kind === "rsi" && (
            <>
              <NumberField
                label="Level"
                value={rule.level}
                onChange={(level) => edit({ ...rule, level })}
              />
              <NumberField
                label="RSI length"
                value={rule.length}
                onChange={(length) => edit({ ...rule, length })}
              />
            </>
          )}
          {rule.kind === "price-ema" && (
            <NumberField
              label="EMA length"
              value={rule.length}
              onChange={(length) => edit({ ...rule, length })}
            />
          )}
          {rule.kind === "ema-cross" && (
            <>
              <NumberField
                label="Fast EMA"
                value={rule.fast}
                onChange={(fast) => edit({ ...rule, fast })}
              />
              <NumberField
                label="Slow EMA"
                value={rule.slow}
                onChange={(slow) => edit({ ...rule, slow })}
              />
            </>
          )}
        </div>
        <p className="text-muted text-[10.5px] leading-snug">{MEANING[rule.kind]}</p>
        <div className="flex items-center justify-between gap-2">
          <label className="flex items-center gap-1.5 text-[11.5px]">
            <input
              type="checkbox"
              checked={repeat}
              onChange={(e) => setRepeat(e.target.checked)}
              className="accent-brand"
            />
            Every time, not just once
          </label>
          <button
            type="submit"
            disabled={!!problem}
            className="bg-brand text-brand-foreground h-8 shrink-0 rounded-md px-3 text-xs font-semibold hover:opacity-90 disabled:opacity-40"
          >
            Add alert
          </button>
        </div>
        <p role="status" className="min-h-4 text-[11px] font-medium">
          {problem ?? note}
        </p>
      </form>

      <div className="border-border mt-1.5 border-t pt-2.5">
        <p className="text-muted text-[10.5px] font-semibold tracking-wide uppercase">
          Your indicator alerts ({alerts.length})
        </p>
        {alerts.length === 0 ? (
          <p className="text-muted mt-1 text-[11px]">No alerts yet.</p>
        ) : (
          <ul className="mt-1 max-h-40 space-y-0.5 overflow-y-auto">
            {alerts.map((a) => (
              <AlertRow key={a.id} alert={a} here={a.symbol === symbol} onClose={onClose} />
            ))}
          </ul>
        )}
      </div>

      <p className="text-muted border-border mt-3 border-t pt-2 text-[10.5px] leading-snug">
        They ring here while Jaguar is open. To get them on your phone too, even with Jaguar closed,{" "}
        <Link href="/hunt" onClick={onClose} className="text-brand-ink font-semibold underline">
          turn on phone alerts
        </Link>
        .
      </p>
    </div>
  );
}

function NumberField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: number;
  onChange: (n: number) => void;
}) {
  return (
    <label>
      <span className="text-muted text-[10.5px]">{label}</span>
      <input
        type="number"
        // An emptied box is NaN: shown empty, and ruleProblem asks for a number.
        value={Number.isFinite(value) ? value : ""}
        onChange={(e) => onChange(e.target.value === "" ? NaN : Number(e.target.value))}
        className={cn(FIELD, "tabular")}
      />
    </label>
  );
}

function AlertRow({
  alert: a,
  here,
  onClose,
}: {
  alert: IndicatorAlert;
  here: boolean;
  onClose: () => void;
}) {
  const waiting = isWaiting(a);
  return (
    <li className="hover:bg-foreground/[0.04] flex items-center gap-2 rounded-md px-1.5 py-1">
      <div className="min-w-0 flex-1">
        <Link
          href={indicatorAlertHref(a)}
          onClick={onClose}
          className="block truncate hover:underline"
        >
          {ruleWords(a.rule, !waiting)}
        </Link>
        <p className="text-muted truncate text-[10.5px]">
          <span className={cn(here && "font-semibold")}>{alertChart(a)}</span>
          {waiting ? (a.repeat ? " · every time" : " · once") : " · rang"}
        </p>
      </div>
      {!waiting && (
        <button
          type="button"
          onClick={() => rearmIndicatorAlert(a.id)}
          className="text-muted hover:text-foreground shrink-0 text-[10.5px] font-medium underline"
        >
          Set again
        </button>
      )}
      <button
        type="button"
        onClick={() => removeIndicatorAlert(a.id)}
        aria-label={`Delete alert: ${ruleWords(a.rule)}, ${alertChart(a)}`}
        className="text-muted hover:text-foreground shrink-0 text-[10.5px] font-medium underline"
      >
        Delete
      </button>
    </li>
  );
}
