"use client";
/**
 * Add a trade by hand: one real trade from anywhere (a broker app, a prop
 * firm, a phone), no file needed. It goes into your broker journal like an
 * imported trade, so the Journal, reviews and every stat use it.
 */
import { useState } from "react";
import { Check, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { importHistory, useAccounts, type ClosedTrade } from "@/features/trade/paper-engine";

export function ManualTrade() {
  const accounts = useAccounts().list.filter((a) => a.imported);
  const [into, setInto] = useState<string>(accounts[0]?.id ?? "new");
  const [startBal, setStartBal] = useState("");
  const [symbol, setSymbol] = useState("");
  const [side, setSide] = useState<"buy" | "sell">("buy");
  const [lots, setLots] = useState("");
  const [entry, setEntry] = useState("");
  const [exit, setExit] = useState("");
  const [stop, setStop] = useState("");
  const [result, setResult] = useState("");
  const [opened, setOpened] = useState("");
  const [closed, setClosed] = useState("");
  const [done, setDone] = useState("");

  const num = (s: string) => Number(s.replace(/,/g, ""));
  const missing = [
    !symbol.trim() && "the market",
    !(num(entry) > 0) && "the entry price",
    !(num(exit) > 0) && "the exit price",
    (result.trim() === "" || Number.isNaN(num(result))) && "the result in money",
    !closed && "when it closed",
    into === "new" && !(num(startBal) > 0) && "the account balance before it",
  ].filter(Boolean) as string[];

  function add() {
    if (missing.length) return;
    const closedAt = new Date(closed).getTime();
    const openedAt = opened ? new Date(opened).getTime() : closedAt;
    const pnl = num(result);
    const lotsN = num(lots) > 0 ? num(lots) : undefined;
    const t: ClosedTrade = {
      id: `hand-${closedAt}-${symbol.trim()}-${entry}-${exit}`,
      symbol: symbol.trim().toUpperCase().replace(/[/\s]/g, "_"),
      side,
      size: lotsN ?? 1,
      entry: num(entry),
      stopLoss: num(stop) > 0 ? num(stop) : num(entry),
      initialStopLoss: num(stop) > 0 ? num(stop) : num(entry),
      openedAt: Math.min(openedAt, closedAt),
      exit: num(exit),
      closedAt,
      reason: "manual",
      pnl,
      fees: 0,
      swap: 0,
      imported: { from: "Added by hand", rawSymbol: symbol.trim(), lots: lotsN },
    } as ClosedTrade;
    const target = accounts.find((a) => a.id === into);
    const res = importHistory({
      name: "My broker trades",
      source: "Added by hand",
      startingBalance: target ? 0 : num(startBal),
      balance: target ? 0 : num(startBal) + pnl,
      trades: [t],
      into: target?.id,
    });
    setInto(res.id);
    setDone(`Added: ${t.symbol} ${side}, ${pnl >= 0 ? "+" : ""}${pnl.toFixed(2)}.`);
    setSymbol("");
    setLots("");
    setEntry("");
    setExit("");
    setStop("");
    setResult("");
    setOpened("");
    setClosed("");
  }

  const field =
    "border-border bg-surface h-10 w-full rounded-lg border px-3 text-[14px] outline-none focus:border-brand";

  return (
    <section className="border-border bg-surface mt-10 rounded-2xl border p-5 sm:p-6">
      <h2 className="text-[18px] font-semibold tracking-tight">Or add one trade by hand</h2>
      <p className="text-muted mt-1 text-[14px] leading-6">
        For a trade from anywhere: your broker app, a prop firm, your phone. No file needed.
      </p>

      <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Label text="Journal">
          <select value={into} onChange={(e) => setInto(e.target.value)} className={field}>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
            <option value="new">New: My broker trades</option>
          </select>
        </Label>
        {into === "new" && (
          <Label text="Balance before this trade">
            <input
              inputMode="decimal"
              value={startBal}
              onChange={(e) => setStartBal(e.target.value)}
              placeholder="1,000"
              className={field}
            />
          </Label>
        )}
        <Label text="Market">
          <input
            value={symbol}
            onChange={(e) => setSymbol(e.target.value)}
            placeholder="EUR/USD, XAU/USD, US30…"
            className={field}
          />
        </Label>
        <Label text="Direction">
          <div className="bg-surface-raised flex h-10 rounded-lg p-1">
            {(["buy", "sell"] as const).map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={side === s}
                onClick={() => setSide(s)}
                className={cn(
                  "flex-1 rounded-md text-[13.5px] font-semibold capitalize",
                  side === s ? "bg-surface shadow-sm" : "text-muted",
                )}
              >
                {s}
              </button>
            ))}
          </div>
        </Label>
        <Label text="Lots (optional)">
          <input
            inputMode="decimal"
            value={lots}
            onChange={(e) => setLots(e.target.value)}
            placeholder="0.10"
            className={field}
          />
        </Label>
        <Label text="Entry price">
          <input
            inputMode="decimal"
            value={entry}
            onChange={(e) => setEntry(e.target.value)}
            className={field}
          />
        </Label>
        <Label text="Exit price">
          <input
            inputMode="decimal"
            value={exit}
            onChange={(e) => setExit(e.target.value)}
            className={field}
          />
        </Label>
        <Label text="Stop loss (optional)">
          <input
            inputMode="decimal"
            value={stop}
            onChange={(e) => setStop(e.target.value)}
            className={field}
          />
        </Label>
        <Label text="Result in money (after costs)">
          <input
            inputMode="decimal"
            value={result}
            onChange={(e) => setResult(e.target.value)}
            placeholder="-25.40 or 61.20"
            className={field}
          />
        </Label>
        <Label text="Opened (optional)">
          <input
            type="datetime-local"
            value={opened}
            max={closed || undefined}
            onChange={(e) => setOpened(e.target.value)}
            className={field}
          />
        </Label>
        <Label text="Closed">
          <input
            type="datetime-local"
            value={closed}
            onChange={(e) => setClosed(e.target.value)}
            className={field}
          />
        </Label>
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-4">
        <button
          type="button"
          onClick={add}
          disabled={missing.length > 0}
          className="bg-brand flex h-11 items-center gap-2 rounded-lg px-5 text-[14px] font-semibold text-white disabled:opacity-45"
        >
          <Plus className="size-4" /> Add to my journal
        </button>
        {missing.length > 0 ? (
          <p className="text-muted text-[13px]">Still needed: {missing.join(", ")}.</p>
        ) : null}
        {done && (
          <p className="text-profit flex items-center gap-1.5 text-[13.5px] font-medium">
            <Check className="size-4" /> {done}
          </p>
        )}
      </div>
    </section>
  );
}

function Label({ text, children }: { text: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="text-muted mb-1.5 block text-[12.5px] font-medium">{text}</span>
      {children}
    </label>
  );
}
