"use client";
import { ManualTrade } from "./manual-trade";
/**
 * Import (/import): bring your real trading history into Jaguar.
 *
 *   1. Pick the file (or drop it). We say how to get it from each platform.
 *   2. Jaguar reads it: MetaTrader 5 / 4, cTrader, TradingView, or any CSV
 *      (for those, you say which column is which).
 *   3. A preview: every number checked before anything is saved.
 *   4. Import into a history-only account (or add to one you imported
 *      before: the same trade never comes in twice). Then the Journal and
 *      Dashboard work on your real trades.
 *
 * The file never leaves this browser.
 */
import { isXlsx, xlsxRows } from "./xlsx";
import { AlertTriangle, ArrowRight, Check, FileUp, History, ShieldCheck } from "lucide-react";
import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";
import { marketInfo } from "@/features/market/symbols";
import { importHistory, useAccounts } from "@/features/trade/paper-engine";
import { toClosedTrades } from "./convert";
import {
  buildFromMapping,
  decodeBytes,
  FIELDS,
  FORMAT_NAMES,
  parseImport,
  parseRows,
  summarize,
  type ImportResult,
  type Mapping,
  type ParseOutcome,
} from "./parse";
import { MT5_SAMPLE } from "./samples";

const HOW_TO = [
  {
    name: "MetaTrader 5",
    steps:
      "Open the History tab (Toolbox). Right-click a trade > Report > HTML or Excel. Pick the whole period.",
  },
  {
    name: "MetaTrader 4",
    steps:
      "Open Account History. Right-click > All History, then right-click > Save as Detailed Report.",
  },
  {
    name: "cTrader",
    steps: "Open History at the bottom. Choose the period, then the export button (CSV).",
  },
  {
    name: "TradingView",
    steps: "Paper Trading panel > History (or Balance history) > the export arrow (CSV).",
  },
  {
    name: "NinjaTrader",
    steps: "Trade Performance > Trades tab > right-click > Export (CSV).",
  },
  {
    name: "Tradovate",
    steps: "Account > Performance > Export (CSV).",
  },
  {
    name: "Anything else",
    steps: "Any CSV with one row per trade. If we can't tell the columns, you choose them.",
  },
] as const;

const ZONES = [
  { label: "As written (my time)", value: "local" },
  { label: "UTC", value: "0" },
  { label: "UTC+2 (MetaTrader, winter)", value: "120" },
  { label: "UTC+3 (MetaTrader, summer)", value: "180" },
] as const;

const day = (ms: number) =>
  new Date(ms).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
const price = (n: number) =>
  Math.abs(n) >= 1000 ? n.toLocaleString("en-US", { maximumFractionDigits: 2 }) : String(n);

export function ImportPage() {
  const accounts = useAccounts();
  const importedAccounts = accounts.list.filter((a) => a.imported);
  const fileRef = useRef<HTMLInputElement>(null);
  const [text, setText] = useState<string | null>(null);
  /** An Excel file arrives as rows, not text. */
  const [sheet, setSheet] = useState<string[][] | null>(null);
  const [readError, setReadError] = useState("");
  const [fileName, setFileName] = useState("");
  const [zone, setZone] = useState<string>("local");
  const [mapping, setMapping] = useState<Mapping | null>(null);
  const [dragging, setDragging] = useState(false);
  const [name, setName] = useState("");
  const [into, setInto] = useState("new");
  const [startEdit, setStartEdit] = useState<string>("");
  const [done, setDone] = useState<{ added: number; duplicates: number } | null>(null);

  const opts = useMemo(() => ({ tzOffsetMin: zone === "local" ? null : Number(zone) }), [zone]);
  const outcome: ParseOutcome | null = useMemo(
    () => (sheet ? parseRows(sheet, opts) : text === null ? null : parseImport(text, opts)),
    [text, sheet, opts],
  );
  const result: ImportResult | null = useMemo(() => {
    if (!outcome) return null;
    if (outcome.kind === "ok") return outcome.result;
    if (outcome.kind === "needs-mapping" && mapping) {
      const r = buildFromMapping(outcome.rows, outcome.headerIndex, mapping, opts);
      return r.trades.length ? r : null;
    }
    return null;
  }, [outcome, mapping, opts]);
  const summary = useMemo(() => (result ? summarize(result) : null), [result]);
  const start =
    startEdit !== "" && Number(startEdit) > 0 ? Number(startEdit) : (summary?.startingBalance ?? 0);
  const finalBalance =
    result?.finalBalance ??
    start + (summary?.net ?? 0) + (summary?.laterFlows.reduce((s, f) => s + f.amount, 0) ?? 0);

  async function readFile(f: File) {
    const bytes = new Uint8Array(await f.arrayBuffer());
    if (isXlsx(bytes)) {
      try {
        const rows = await xlsxRows(bytes);
        load("", f.name);
        setSheet(rows);
      } catch (e) {
        load("", f.name);
        setReadError((e as Error).message);
      }
      return;
    }
    load(decodeBytes(bytes), f.name);
  }
  function load(t: string, n: string) {
    setText(t);
    setSheet(null);
    setReadError("");
    setFileName(n);
    setMapping(null);
    setStartEdit("");
    setDone(null);
  }
  function runImport() {
    if (!result || !summary) return;
    const trades = toClosedTrades(result);
    const res = importHistory({
      name: name || `${FORMAT_NAMES[result.format].split(" ")[0]} history`,
      source: FORMAT_NAMES[result.format],
      currency: result.currency,
      startingBalance: start,
      balance: finalBalance,
      trades,
      cashFlows: summary.laterFlows,
      into: into === "new" ? undefined : into,
    });
    setDone({ added: res.added, duplicates: res.duplicates });
  }

  const unknownMarkets =
    summary?.markets.filter((m) => !marketInfo(m.symbol)).map((m) => m.symbol) ?? [];

  return (
    <div className="mx-auto max-w-5xl">
      <h1 className="text-[22px] font-semibold tracking-tight">Import your trading history</h1>
      <p className="text-muted mt-1 max-w-2xl text-[14px] leading-relaxed">
        Bring your real trades from MetaTrader, cTrader or TradingView. Jaguar journals them, scores
        them and shows you your patterns, for free.
      </p>
      <p className="text-muted mt-2 flex items-center gap-1.5 text-[12.5px]">
        <ShieldCheck className="text-foreground size-4" aria-hidden /> Your file is read in this
        browser. It is never uploaded anywhere.
      </p>

      <div className="border-border bg-surface mt-4 rounded-xl border p-4">
        <p className="text-[14px] font-semibold">Why bring your real trades here?</p>
        <p className="text-muted mt-1 max-w-3xl text-[13px] leading-relaxed">
          MetaTrader and cTrader show you a list of trades. They don&apos;t tell you why you win or
          lose. Bring your real trades in, and they get the same Journal, Reports and score as your
          practice:
        </p>
        <ul className="text-muted mt-2 grid gap-2 text-[13px] leading-relaxed md:grid-cols-3">
          <li>
            <span className="text-foreground font-medium">Find your real edge.</span> Your best
            hours, markets and setups, from years of real money.
          </li>
          <li>
            <span className="text-foreground font-medium">Find your real leaks.</span> See exactly
            what your mistakes have cost you, in your own numbers.
          </li>
          <li>
            <span className="text-foreground font-medium">Compare practice and real.</span> Are you
            as disciplined with real money as you are in Jaguar?
          </li>
        </ul>
        <p className="text-muted mt-2 text-[12.5px]">
          Your real trades get their own section in the sidebar,{" "}
          <span className="text-foreground font-medium">Broker journal</span>, with its own
          Overview, Journal and Reports. They never mix with your practice.
        </p>
      </div>

      {/* ---- 1. The file ---- */}
      <section className="mt-6 grid gap-4 lg:grid-cols-[1fr_20rem]">
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            const f = e.dataTransfer.files[0];
            if (f) void readFile(f);
          }}
          className={cn(
            "bg-surface flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-10 text-center",
            dragging ? "border-brand bg-brand/5" : "border-border",
          )}
        >
          <FileUp className="text-foreground size-8" aria-hidden />
          <p className="mt-3 text-[15px] font-semibold">
            {fileName ? fileName : "Drop your history file here"}
          </p>
          <p className="text-muted mt-1 text-[12.5px]">
            HTML or Excel from MetaTrader, or a CSV file
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="bg-brand h-9 rounded-md px-4 text-[13px] font-semibold text-white hover:opacity-90"
            >
              Choose a file
            </button>
            <button
              type="button"
              onClick={() => load(MT5_SAMPLE, "Sample MetaTrader 5 report.html")}
              className="border-border hover:bg-foreground/5 h-9 rounded-md border px-4 text-[13px] font-medium"
            >
              Try it with a sample
            </button>
          </div>
          <input
            ref={fileRef}
            type="file"
            accept=".htm,.html,.csv,.txt,.xlsx"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void readFile(f);
              e.target.value = "";
            }}
          />
          <label className="text-muted mt-5 flex items-center gap-2 text-[12.5px]">
            Times in the file are
            <select
              value={zone}
              onChange={(e) => setZone(e.target.value)}
              className="border-border bg-surface text-foreground h-8 rounded-md border px-2 text-[12.5px]"
            >
              {ZONES.map((z) => (
                <option key={z.value} value={z.value}>
                  {z.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="border-border bg-surface rounded-xl border p-4">
          <p className="text-[13px] font-semibold">How to get your file</p>
          <dl className="mt-2 space-y-2.5">
            {HOW_TO.map((h) => (
              <div key={h.name}>
                <dt className="text-[12.5px] font-medium">{h.name}</dt>
                <dd className="text-muted text-[12px] leading-relaxed">{h.steps}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      {/* ---- Problems ---- */}
      {readError && (
        <p className="bg-loss/10 text-loss mt-4 rounded-lg px-3 py-2.5 text-[13px]">{readError}</p>
      )}
      {outcome?.kind === "error" && (
        <p className="bg-loss/10 text-loss mt-4 flex gap-2 rounded-lg px-3 py-2.5 text-[13px] leading-relaxed">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden /> {outcome.message}
        </p>
      )}

      {/* ---- 2. Which column is which (plain CSV) ---- */}
      {outcome?.kind === "needs-mapping" && (
        <MappingStep
          headers={outcome.headers}
          sample={outcome.rows.slice(outcome.headerIndex + 1, outcome.headerIndex + 4)}
          initial={mapping ?? outcome.guess}
          onApply={setMapping}
          failed={mapping !== null && !result}
        />
      )}

      {/* ---- 3. Preview ---- */}
      {result && summary && !done && (
        <section className="mt-8">
          <h2 className="text-[17px] font-semibold tracking-tight">
            Found {summary.trades.toLocaleString("en-US")} trades in your{" "}
            {FORMAT_NAMES[result.format]}
          </h2>
          <p className="text-muted mt-0.5 text-[13px]">
            {day(summary.from)} to {day(summary.to)}. Check the numbers, then import.
          </p>

          <div className="mt-4 grid grid-cols-2 gap-2 md:grid-cols-4">
            <Stat
              label="Net result"
              value={formatMoney(summary.net)}
              tone={summary.net >= 0 ? "profit" : "loss"}
            />
            <Stat
              label="Win rate"
              value={`${Math.round((summary.wins / Math.max(summary.trades, 1)) * 100)}%`}
              sub={`${summary.wins} won, ${summary.trades - summary.wins} lost`}
            />
            <Stat label="Costs (commission + swap)" value={formatMoney(summary.costs)} />
            <Stat
              label="Balance at the end"
              value={formatMoney(finalBalance)}
              sub={
                result.finalBalance !== undefined
                  ? "As your broker reports it"
                  : "Worked out from the trades"
              }
            />
          </div>

          <div className="mt-3 grid gap-3 md:grid-cols-2">
            <div className="border-border bg-surface rounded-xl border p-4">
              <p className="text-[13px] font-semibold">Markets</p>
              <ul className="mt-2 space-y-1 text-[12.5px]">
                {summary.markets.slice(0, 8).map((m) => (
                  <li key={m.symbol} className="flex justify-between gap-3 tabular-nums">
                    <span>{marketInfo(m.symbol)?.displayName ?? m.symbol}</span>
                    <span className="text-muted">
                      {m.trades} trades ·{" "}
                      <span className={m.net >= 0 ? "text-profit" : "text-loss"}>
                        {formatMoney(m.net)}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="border-border bg-surface rounded-xl border p-4">
              <p className="text-[13px] font-semibold">Money in and out</p>
              <dl className="mt-2 space-y-1 text-[12.5px] tabular-nums">
                <Row label="Deposits" value={formatMoney(summary.deposits)} />
                <Row label="Withdrawals" value={formatMoney(summary.withdrawals)} />
                <div className="flex items-center justify-between gap-3">
                  <dt>Starting balance (for % results)</dt>
                  <dd>
                    <input
                      inputMode="decimal"
                      value={
                        startEdit === ""
                          ? String(Math.round(summary.startingBalance * 100) / 100)
                          : startEdit
                      }
                      onChange={(e) => setStartEdit(e.target.value.replace(/[^\d.]/g, ""))}
                      aria-label="Starting balance"
                      className="border-border focus:border-brand h-7 w-28 rounded-md border bg-transparent px-2 text-right outline-none"
                    />
                  </dd>
                </div>
              </dl>
              {result.currency && result.currency !== "USD" && (
                <p className="text-muted mt-2 text-[12px] leading-relaxed">
                  Your account is in {result.currency}. Amounts come in exactly as your broker wrote
                  them.
                </p>
              )}
            </div>
          </div>

          {(result.warnings.length > 0 || unknownMarkets.length > 0) && (
            <ul className="mt-3 space-y-1.5">
              {result.warnings.map((w) => (
                <li key={w} className="text-muted flex gap-2 text-[12.5px] leading-relaxed">
                  <AlertTriangle className="text-foreground mt-0.5 size-3.5 shrink-0" aria-hidden />{" "}
                  {w}
                </li>
              ))}
              {unknownMarkets.length > 0 && (
                <li className="text-muted flex gap-2 text-[12.5px] leading-relaxed">
                  <AlertTriangle className="text-foreground mt-0.5 size-3.5 shrink-0" aria-hidden />
                  {unknownMarkets.slice(0, 6).join(", ")}
                  {unknownMarkets.length > 6 ? " and more" : ""}{" "}
                  {unknownMarkets.length > 1 ? "aren't" : "isn't"} on Jaguar&apos;s charts yet.
                  Those trades still count in your journal and every stat; only the chart replay
                  won&apos;t show for them.
                </li>
              )}
            </ul>
          )}

          <div className="border-border mt-4 overflow-x-auto rounded-xl border">
            <table className="w-full text-[12.5px] tabular-nums">
              <thead className="text-muted bg-foreground/[0.03]">
                <tr className="text-left">
                  {["Closed", "Market", "Side", "Size", "Entry", "Exit", "Stop", "Result"].map(
                    (h) => (
                      <th
                        key={h}
                        className={cn("px-3 py-2 font-medium", h === "Result" && "text-right")}
                      >
                        {h}
                      </th>
                    ),
                  )}
                </tr>
              </thead>
              <tbody className="divide-border divide-y">
                {[...result.trades]
                  .sort((a, b) => b.closedAt - a.closedAt)
                  .slice(0, 25)
                  .map((t) => (
                    <tr key={t.ticket}>
                      <td className="px-3 py-1.5 whitespace-nowrap">{day(t.closedAt)}</td>
                      <td className="px-3 py-1.5" title={t.rawSymbol}>
                        {marketInfo(t.symbol)?.displayName ?? t.symbol}
                      </td>
                      <td className="px-3 py-1.5 capitalize">{t.side}</td>
                      <td className="px-3 py-1.5">
                        {t.lots !== undefined ? `${t.lots} lots` : t.size}
                      </td>
                      <td className="px-3 py-1.5">{price(t.entry)}</td>
                      <td className="px-3 py-1.5">{price(t.exit)}</td>
                      <td className="text-muted px-3 py-1.5">
                        {t.stopLoss !== undefined ? price(t.stopLoss) : "None"}
                      </td>
                      <td
                        className={cn(
                          "px-3 py-1.5 text-right font-medium",
                          t.pnl >= 0 ? "text-profit" : "text-loss",
                        )}
                      >
                        {formatMoney(t.pnl)}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
            {result.trades.length > 25 && (
              <p className="text-muted border-border border-t px-3 py-2 text-[12px]">
                Showing the latest 25 of {result.trades.length.toLocaleString("en-US")}. All of them
                come in.
              </p>
            )}
          </div>

          {/* ---- 4. Import ---- */}
          <div className="border-border bg-surface mt-4 rounded-xl border p-4">
            <p className="text-[13px] font-semibold">Where should they go?</p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <select
                value={into}
                onChange={(e) => setInto(e.target.value)}
                aria-label="Import into"
                className="border-border bg-surface h-9 rounded-md border px-2 text-[13px]"
              >
                <option value="new">A new history account</option>
                {importedAccounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    Add to {a.name} (skips trades it already has)
                  </option>
                ))}
              </select>
              {into === "new" && (
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={24}
                  placeholder={`${FORMAT_NAMES[result.format].split(" ")[0]} history`}
                  aria-label="Account name"
                  className="border-border focus:border-brand h-9 w-56 rounded-md border bg-transparent px-2.5 text-[13px] outline-none"
                />
              )}
            </div>
            <p className="text-muted mt-2 text-[12px] leading-relaxed">
              These go to the Broker journal in the sidebar: its own Overview, Trades and Reports.
              Your practice accounts stay exactly as they are.
            </p>
            <button
              type="button"
              onClick={runImport}
              className="bg-brand mt-3 flex h-10 items-center gap-2 rounded-md px-5 text-[13.5px] font-semibold text-white hover:opacity-90"
            >
              <History className="size-4" aria-hidden /> Import{" "}
              {summary.trades.toLocaleString("en-US")} trades
            </button>
          </div>
        </section>
      )}

      {/* ---- Done ---- */}
      {done && (
        <section className="border-border bg-surface mt-8 rounded-xl border p-5">
          <p className="flex items-center gap-2 text-[16px] font-semibold">
            <Check className="text-foreground size-5" aria-hidden />
            {done.added.toLocaleString("en-US")} trades imported
          </p>
          {done.duplicates > 0 && (
            <p className="text-muted mt-1 text-[13px]">
              {done.duplicates.toLocaleString("en-US")} were already there, so they were skipped.
            </p>
          )}
          <p className="text-muted mt-1 text-[13px]">
            They&apos;re in the Broker journal, in the sidebar. Here&apos;s where to study them:
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {[
              { href: "/real", label: "Overview: your broker trading at a glance" },
              { href: "/real/journal", label: "Trades: every trade, day by day" },
              { href: "/real/reports", label: "Reports: your edge and your leaks" },
            ].map((l) => (
              <Link
                key={l.href}
                href={l.href}
                className="border-border hover:bg-foreground/5 flex h-9 items-center gap-1.5 rounded-md border px-3 text-[13px] font-medium"
              >
                {l.label} <ArrowRight className="size-3.5" aria-hidden />
              </Link>
            ))}
          </div>
        </section>
      )}
      <ManualTrade />
    </div>
  );
}

function Stat({
  label,
  value,
  sub,
  tone,
}: {
  label: string;
  value: string;
  sub?: string;
  tone?: "profit" | "loss";
}) {
  return (
    <div className="border-border bg-surface rounded-xl border p-3">
      <p className="text-muted text-[11.5px]">{label}</p>
      <p
        className={cn(
          "mt-0.5 text-[18px] font-semibold tabular-nums",
          tone === "profit" && "text-profit",
          tone === "loss" && "text-loss",
        )}
      >
        {value}
      </p>
      {sub && <p className="text-muted text-[11.5px]">{sub}</p>}
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-3">
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}

/** For a plain CSV: say which column holds what (our best guess is filled in). */
function MappingStep({
  headers,
  sample,
  initial,
  onApply,
  failed,
}: {
  headers: string[];
  sample: string[][];
  initial: Mapping;
  onApply: (m: Mapping) => void;
  failed: boolean;
}) {
  const [m, setM] = useState<Mapping>(initial);
  const missing = FIELDS.filter((f) => f.required && m[f.key] === undefined);
  const noMoney = m.profit === undefined && m.size === undefined;
  return (
    <section className="border-border bg-surface mt-6 rounded-xl border p-4">
      <p className="text-[14px] font-semibold">Which column is which?</p>
      <p className="text-muted mt-0.5 text-[12.5px] leading-relaxed">
        We couldn&apos;t tell for sure. Match your columns below: we filled in our best guess. You
        need at least the market, buy or sell, close time, entry, exit, and either the profit or the
        size.
      </p>
      <div className="mt-3 overflow-x-auto">
        <table className="text-[12px] tabular-nums">
          <thead>
            <tr>
              {headers.map((h, i) => (
                <th
                  key={i}
                  className="text-muted px-2 py-1 text-left font-medium whitespace-nowrap"
                >
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sample.map((r, i) => (
              <tr key={i}>
                {headers.map((_, j) => (
                  <td key={j} className="px-2 py-1 whitespace-nowrap">
                    {r[j]}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {FIELDS.map((f) => (
          <label key={f.key} className="flex items-center justify-between gap-2 text-[12.5px]">
            <span>
              {f.label}
              {f.required && <span className="text-muted"> *</span>}
            </span>
            <select
              value={m[f.key] ?? ""}
              onChange={(e) =>
                setM({ ...m, [f.key]: e.target.value === "" ? undefined : Number(e.target.value) })
              }
              className="border-border bg-surface h-8 w-40 rounded-md border px-2"
            >
              <option value="">Not in the file</option>
              {headers.map((h, i) => (
                <option key={i} value={i}>
                  {h || `Column ${i + 1}`}
                </option>
              ))}
            </select>
          </label>
        ))}
      </div>
      {failed && (
        <p className="text-loss mt-2 text-[12.5px]">
          No trades could be read with these columns. Check buy/sell and the prices.
        </p>
      )}
      <button
        type="button"
        disabled={missing.length > 0 || noMoney}
        onClick={() => onApply(m)}
        className="bg-brand mt-3 h-9 rounded-md px-4 text-[13px] font-semibold text-white hover:opacity-90 disabled:opacity-40"
      >
        Read my trades
      </button>
    </section>
  );
}
