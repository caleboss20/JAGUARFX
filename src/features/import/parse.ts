/**
 * Import your trading history from another platform.
 *
 * Reads the files traders already have, as they come out of the platform:
 *
 *   MetaTrader 5   History > right-click > Report > HTML   ("Positions" table)
 *   MetaTrader 4   Account History > Save as Detailed Report (HTML)
 *   cTrader        History > Export (CSV)
 *   TradingView    Paper Trading > History or Balance history > Export (CSV)
 *   Anything else  a CSV with one row per trade: you say which column is which
 *
 * Pure functions only (no browser APIs), so every format is unit-tested with
 * real-shaped files (import.test.ts). The page turns the result into a
 * history-only account (paper-engine importHistory).
 */
import { FOREX_SYMBOLS, TICKER_SYMBOLS } from "@/features/market/symbols";

export type FormatId =
  "mt5" | "mt4" | "ctrader" | "tv-orders" | "tv-balance" | "ninjatrader" | "tradovate" | "csv";

export const FORMAT_NAMES: Record<FormatId, string> = {
  mt5: "MetaTrader 5 report",
  mt4: "MetaTrader 4 statement",
  ctrader: "cTrader history",
  "tv-orders": "TradingView paper trading orders",
  "tv-balance": "TradingView balance history",
  ninjatrader: "NinjaTrader trades",
  tradovate: "Tradovate performance",
  csv: "CSV file",
};

export type ImportedTrade = {
  /** Stable id from the platform's ticket / position number (re-imports never duplicate). */
  ticket: string;
  /** Jaguar's symbol when we know the market ("EUR_USD"), else the cleaned name ("US30"). */
  symbol: string;
  /** As written in the file ("EURUSD.r"). */
  rawSymbol: string;
  side: "buy" | "sell";
  /** Lots as the platform showed them, when it uses lots. */
  lots?: number;
  /** Units (Jaguar's size: lots x lot size for markets we know). */
  size: number;
  entry: number;
  exit: number;
  stopLoss?: number;
  takeProfit?: number;
  openedAt: number;
  closedAt: number;
  /** Broker money, in the account's currency. Costs are negative. */
  commission: number;
  swap: number;
  /** The trade's profit before costs. */
  profit: number;
  /** Net result: profit + commission + swap (+ taxes). */
  pnl: number;
};

export type BalanceOp = { at: number; amount: number; note: string };

export type ImportResult = {
  format: FormatId;
  trades: ImportedTrade[];
  /** Deposits, withdrawals and credits found in the file. */
  balanceOps: BalanceOp[];
  currency?: string;
  /** The balance the file reports at the end, when it does. */
  finalBalance?: number;
  /** Plain-English notes about anything we skipped or guessed. */
  warnings: string[];
};

/** The columns a plain CSV needs (or can have). */
export const FIELDS = [
  { key: "symbol", label: "Market (symbol)", required: true },
  { key: "side", label: "Buy or sell", required: true },
  { key: "openTime", label: "Open time", required: false },
  { key: "closeTime", label: "Close time", required: true },
  { key: "entry", label: "Entry price", required: true },
  { key: "exit", label: "Exit price", required: true },
  { key: "size", label: "Size (lots or units)", required: false },
  { key: "profit", label: "Profit / result", required: false },
  { key: "commission", label: "Commission", required: false },
  { key: "swap", label: "Swap", required: false },
  { key: "sl", label: "Stop loss", required: false },
  { key: "tp", label: "Take profit", required: false },
  { key: "id", label: "Ticket / ID", required: false },
] as const;
export type FieldKey = (typeof FIELDS)[number]["key"];
export type Mapping = Partial<Record<FieldKey, number>>;

export type ParseOptions = {
  /**
   * How to read times written without a time zone: null = as written, in
   * your own time; a number = the file's offset from UTC in minutes (most
   * MetaTrader servers run at UTC+2 in winter, UTC+3 in summer).
   */
  tzOffsetMin: number | null;
  /** US-style dates (12/3/2026 = 3 December): NinjaTrader and Tradovate. */
  monthFirst?: boolean;
};

export type ParseOutcome =
  | { kind: "ok"; result: ImportResult }
  | {
      kind: "needs-mapping";
      headers: string[];
      rows: string[][];
      headerIndex: number;
      guess: Mapping;
    }
  | { kind: "error"; message: string };

// ---------------------------------------------------------------------------
// Reading the file
// ---------------------------------------------------------------------------

/**
 * Bytes to text. MetaTrader 5 saves its reports as UTF-16, which looks like
 * garbage if read as UTF-8, so the byte order mark (or the zero bytes) decides.
 */
export function decodeBytes(bytes: Uint8Array): string {
  const utf16le =
    (bytes[0] === 0xff && bytes[1] === 0xfe) ||
    (bytes.length > 3 && bytes[1] === 0 && bytes[3] === 0 && bytes[0] !== 0);
  const utf16be = bytes[0] === 0xfe && bytes[1] === 0xff;
  const enc = utf16le ? "utf-16le" : utf16be ? "utf-16be" : "utf-8";
  return new TextDecoder(enc).decode(bytes).replace(/^﻿/, "");
}

const ENTITIES: Record<string, string> = {
  nbsp: " ",
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  "#39": "'",
};

function cellText(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<[^>]*>/g, "")
    .replace(/&(#?\w+);/g, (m, e: string) =>
      e in ENTITIES
        ? ENTITIES[e]
        : e.startsWith("#")
          ? String.fromCharCode(Number(e.slice(1).replace(/^x/i, "0x")))
          : m,
    )
    .replace(/[\s ]+/g, " ")
    .trim();
}

/** Every table row in an HTML file, cells as text (colspan spread out, so columns line up). */
export function htmlRows(html: string): string[][] {
  const rows: string[][] = [];
  const trRe = /<tr\b[^>]*>([\s\S]*?)(?=<tr\b|<\/table|$)/gi;
  let tr: RegExpExecArray | null;
  while ((tr = trRe.exec(html))) {
    const cells: string[] = [];
    const tdRe = /<t([dh])\b([^>]*)>([\s\S]*?)(?=<t[dh]\b|<\/tr|$)/gi;
    let td: RegExpExecArray | null;
    while ((td = tdRe.exec(tr[1]))) {
      // MetaTrader pads some rows with hidden spacer cells: they aren't columns.
      if (/class\s*=\s*["']?hidden/i.test(td[2])) continue;
      const span = Number(/colspan\s*=\s*["']?(\d+)/i.exec(td[2])?.[1] ?? 1);
      cells.push(cellText(td[3].replace(/<\/t[dh]>[\s\S]*$/i, "")));
      for (let i = 1; i < Math.min(span, 50); i++) cells.push("");
    }
    if (cells.some((c) => c !== "")) rows.push(cells);
  }
  return rows;
}

/** CSV (comma, semicolon or tab) to rows, quotes handled. */
export function csvRows(text: string): string[][] {
  const first = text.split(/\r?\n/, 1)[0] ?? "";
  const count = (ch: string) => first.split(ch).length - 1;
  const delim = [",", ";", "\t"].reduce((a, b) => (count(b) > count(a) ? b : a), ",");
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === delim) {
      row.push(cell.trim());
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cell.trim());
      if (row.some((c) => c !== "")) rows.push(row);
      row = [];
      cell = "";
    } else cell += ch;
  }
  row.push(cell.trim());
  if (row.some((c) => c !== "")) rows.push(row);
  return rows;
}

// ---------------------------------------------------------------------------
// Numbers, times, symbols
// ---------------------------------------------------------------------------

/** "1 234.56", "1,234.56", "-0.70", "1.234,56", "0.10 Lots", "(12.50)" -> number (NaN if none). */
export function parseNum(raw: string | undefined): number {
  if (raw === undefined) return NaN;
  let s = raw.replace(/[\s ']/g, "");
  // Accounting style "(12.50)" or "$(12.50)" means negative.
  const negParen = /^[^\d(]*\(.*\)$/.test(s);
  const m = /[-+−]?\d[\d.,]*/.exec(s.replace("−", "-"));
  if (!m) return NaN;
  s = m[0];
  const lastComma = s.lastIndexOf(",");
  const lastDot = s.lastIndexOf(".");
  if (lastComma >= 0 && lastDot >= 0) {
    // Both: whichever comes last is the decimal mark.
    s = lastComma > lastDot ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
  } else if (lastComma >= 0) {
    // Only commas: "1,234" / "1,234,567" are thousands; "12,5" is a decimal.
    s = /^[-+]?\d{1,3}(,\d{3})+$/.test(s) ? s.replace(/,/g, "") : s.replace(",", ".");
  }
  const n = Number(s);
  return negParen ? -Math.abs(n) : n;
}

/**
 * A date and time in any of the shapes platforms write:
 *   2024.03.05 10:15:23   2024-03-05 10:15:23.123   2024-03-05T10:15:23Z
 *   05/03/2024 10:15:23 (day first unless that's impossible)
 */
export function parseTime(
  raw: string | undefined,
  tzOffsetMin: number | null,
  monthFirst = false,
): number {
  if (!raw) return NaN;
  const s = raw.trim();
  // An Excel date number (days since 1900): its wall-clock time, like a written date.
  if (/^\d{5}(\.\d+)?$/.test(s)) {
    const w = new Date(Math.round((Number(s) - 25569) * 86_400_000));
    const parts = [
      w.getUTCFullYear(),
      w.getUTCMonth(),
      w.getUTCDate(),
      w.getUTCHours(),
      w.getUTCMinutes(),
      w.getUTCSeconds(),
    ] as const;
    if (tzOffsetMin === null) return new Date(...parts).getTime();
    return Date.UTC(...parts) - tzOffsetMin * 60_000;
  }
  if (/T\d.*(Z|[+-]\d\d:?\d\d)$/.test(s)) return Date.parse(s);
  let y: number, mo: number, d: number;
  let rest: string;
  let m = /^(\d{4})[.\-/](\d{1,2})[.\-/](\d{1,2})[ T]*(.*)$/.exec(s);
  if (m) {
    [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
    rest = m[4];
  } else {
    m = /^(\d{1,2})[.\-/](\d{1,2})[.\-/](\d{4})[ T,]*(.*)$/.exec(s);
    if (!m) {
      const t = Date.parse(s);
      return Number.isNaN(t) ? NaN : t;
    }
    const a = Number(m[1]);
    const b = Number(m[2]);
    // Day first (most of the world, cTrader), unless the second number can't be a
    // month; month first for US exports (NinjaTrader, Tradovate) unless it can't be.
    if (monthFirst) [mo, d] = a > 12 ? [b, a] : [a, b];
    else [d, mo] = b > 12 ? [b, a] : [a, b];
    y = Number(m[3]);
    rest = m[4];
  }
  const t = /^(\d{1,2}):(\d{2})(?::(\d{2})(?:[.,](\d{1,3}))?)?\s*(AM|PM)?/i.exec(rest);
  let h = t ? Number(t[1]) : 0;
  const mi = t ? Number(t[2]) : 0;
  const sec = t?.[3] ? Number(t[3]) : 0;
  const ms = t?.[4] ? Number(t[4].padEnd(3, "0")) : 0;
  if (t?.[5]) h = (h % 12) + (/pm/i.test(t[5]) ? 12 : 0);
  if (tzOffsetMin === null) return new Date(y, mo - 1, d, h, mi, sec, ms).getTime();
  return Date.UTC(y, mo - 1, d, h, mi, sec, ms) - tzOffsetMin * 60_000;
}

const CRYPTO = new Set(TICKER_SYMBOLS.map((s) => s.symbol.replace(/USDT$/, "")));
const CURRENCIES = new Set([
  "EUR",
  "USD",
  "GBP",
  "JPY",
  "AUD",
  "NZD",
  "CAD",
  "CHF",
  "SEK",
  "NOK",
  "DKK",
  "SGD",
  "HKD",
  "ZAR",
  "MXN",
  "TRY",
  "PLN",
  "CNH",
  "XAU",
  "XAG",
]);

/**
 * A broker's symbol to Jaguar's: "EURUSD.r", "EURUSDm", "#EURUSD", "OANDA:EUR_USD"
 * -> "EUR_USD"; "XAUUSD+" / "GOLD" -> "XAU_USD"; "BTCUSD" / "BINANCE:BTCUSDT" ->
 * "BTCUSDT". Markets Jaguar doesn't trade keep a clean name: "US30.cash" -> "US30".
 */
export function mapSymbol(raw: string): string {
  const noPrefix = raw
    .trim()
    .replace(/^[^:]*:/, "")
    .replace(/^[#!]+/, "");
  const up = noPrefix.toUpperCase();
  if (/^GOLD\b/.test(up)) return "XAU_USD";
  const pair = /^([A-Z]{3})[/_-]?([A-Z]{3,4})/.exec(up);
  if (pair) {
    const [, base, quote] = pair;
    if (CRYPTO.has(base) && (quote === "USD" || quote === "USDT")) return `${base}USDT`;
    const fx = `${base}_${quote.slice(0, 3)}`;
    if (FOREX_SYMBOLS.some((f) => f.symbol === fx)) return fx;
    if (CURRENCIES.has(base) && CURRENCIES.has(quote.slice(0, 3)))
      return `${base}${quote.slice(0, 3)}`;
  }
  return up.split(/[.\-+#!_\s]/).filter(Boolean)[0] ?? up;
}

/** Units for Jaguar from lots: forex and gold use their lot size; everything else 1 lot = 1 unit. */
export function unitsFromLots(symbol: string, lots: number): number {
  const fx = FOREX_SYMBOLS.find((f) => f.symbol === symbol);
  if (fx) return lots * fx.lotUnits;
  // Other currency pairs Jaguar doesn't list still trade in 100,000-unit lots.
  if (/^[A-Z]{6}$/.test(symbol) && CURRENCIES.has(symbol.slice(0, 3))) {
    return lots * (symbol.startsWith("XA") ? 100 : 100_000);
  }
  return lots;
}

const sideOf = (raw: string | undefined): "buy" | "sell" | null => {
  const s = (raw ?? "").trim().toLowerCase();
  if (/^(buy|long|b)\b/.test(s)) return "buy";
  if (/^(sell|short|s)\b/.test(s)) return "sell";
  return null;
};

const norm = (h: string) => h.toLowerCase().replace(/[^a-z]/g, "");

function finish(
  t: Omit<ImportedTrade, "symbol" | "size" | "pnl"> & {
    size?: number;
    taxes?: number;
    pnl?: number;
  },
): ImportedTrade {
  const symbol = mapSymbol(t.rawSymbol);
  const size = t.size ?? unitsFromLots(symbol, t.lots ?? 0);
  return {
    ticket: t.ticket,
    symbol,
    rawSymbol: t.rawSymbol,
    side: t.side,
    lots: t.lots,
    size,
    entry: t.entry,
    exit: t.exit,
    stopLoss: t.stopLoss && t.stopLoss > 0 ? t.stopLoss : undefined,
    takeProfit: t.takeProfit && t.takeProfit > 0 ? t.takeProfit : undefined,
    openedAt: t.openedAt,
    closedAt: t.closedAt,
    commission: t.commission || 0,
    swap: t.swap || 0,
    profit: t.profit,
    pnl: t.pnl ?? t.profit + (t.commission || 0) + (t.swap || 0) + (t.taxes || 0),
  };
}

const valid = (t: ImportedTrade) =>
  Number.isFinite(t.entry) &&
  Number.isFinite(t.exit) &&
  Number.isFinite(t.closedAt) &&
  Number.isFinite(t.openedAt) &&
  Number.isFinite(t.pnl) &&
  t.size > 0;

/** The value right after a label cell ("Balance:" -> "10 245.30"), anywhere in the rows. */
function labelValue(rows: string[][], label: RegExp): number | undefined {
  for (const r of rows)
    for (let i = 0; i < r.length; i++)
      if (label.test(r[i])) {
        for (let j = i + 1; j < r.length; j++) {
          const n = parseNum(r[j]);
          if (r[j] !== "" && Number.isFinite(n)) return n;
        }
      }
  return undefined;
}

// ---------------------------------------------------------------------------
// MetaTrader 5: the "Positions" table (+ balance deals)
// ---------------------------------------------------------------------------

function parseMt5(rows: string[][], text: string, opts: ParseOptions): ImportResult | null {
  const hi = rows.findIndex((r) => {
    const n = r.map(norm);
    return (
      n.includes("position") &&
      n.includes("symbol") &&
      n.includes("volume") &&
      n.filter((x) => x === "time").length >= 2
    );
  });
  if (hi < 0) return null;
  const h = rows[hi].map(norm);
  const nth = (name: string, k: number) =>
    h.reduce<number[]>((a, x, i) => (x === name ? [...a, i] : a), [])[k];
  const c = {
    open: nth("time", 0),
    close: nth("time", 1),
    id: h.indexOf("position"),
    symbol: h.indexOf("symbol"),
    type: h.indexOf("type"),
    volume: h.indexOf("volume"),
    entry: nth("price", 0),
    exit: nth("price", 1),
    sl: h.indexOf("sl"),
    tp: h.indexOf("tp"),
    commission: h.indexOf("commission"),
    swap: h.indexOf("swap"),
    profit: h.lastIndexOf("profit"),
  };
  const trades: ImportedTrade[] = [];
  const warnings: string[] = [];
  let skipped = 0;
  for (let i = hi + 1; i < rows.length; i++) {
    const r = rows[i];
    const nonEmpty = r.filter((x) => x !== "");
    if (nonEmpty.length <= 2 && i > hi + 1) break; // next section ("Orders", "Deals")
    if (norm(r[0] ?? "") === "time") break;
    const side = sideOf(r[c.type]);
    if (!side) continue;
    const lotsCell = r[c.volume] ?? "";
    // Partly closed positions show "0.5 / 1" (closed / opened): count what closed.
    const lots = parseNum(lotsCell.split("/")[0]);
    const t = finish({
      ticket: `mt5-${r[c.id]}`,
      rawSymbol: r[c.symbol],
      side,
      lots,
      entry: parseNum(r[c.entry]),
      exit: parseNum(r[c.exit]),
      stopLoss: parseNum(r[c.sl]),
      takeProfit: parseNum(r[c.tp]),
      openedAt: parseTime(r[c.open], opts.tzOffsetMin, opts.monthFirst),
      closedAt: parseTime(r[c.close], opts.tzOffsetMin, opts.monthFirst),
      commission: parseNum(r[c.commission]) || 0,
      swap: parseNum(r[c.swap]) || 0,
      profit: parseNum(r[c.profit]),
    });
    if (valid(t)) trades.push(t);
    else skipped++;
  }
  if (skipped)
    warnings.push(
      `${skipped} row${skipped > 1 ? "s" : ""} in Positions couldn't be read and were skipped.`,
    );

  // Deposits and withdrawals: "balance" / "credit" deals in the Deals table.
  const balanceOps: BalanceOp[] = [];
  const di = rows.findIndex((r) => {
    const n = r.map(norm);
    return n.includes("deal") && n.includes("direction") && n.includes("balance");
  });
  let finalBalance: number | undefined;
  if (di >= 0) {
    const dh = rows[di].map(norm);
    const col = (k: string) => dh.indexOf(k);
    for (let i = di + 1; i < rows.length; i++) {
      const r = rows[i];
      if (r.filter((x) => x !== "").length <= 2) break;
      const type = (r[col("type")] ?? "").toLowerCase();
      const bal = parseNum(r[col("balance")]);
      if (Number.isFinite(bal)) finalBalance = bal;
      if (/balance|credit|deposit|withdraw/.test(type)) {
        const amount = parseNum(r[col("profit")]);
        if (Number.isFinite(amount))
          balanceOps.push({
            at: parseTime(r[col("time")], opts.tzOffsetMin, opts.monthFirst),
            amount,
            note: r[col("comment")] || type,
          });
      }
    }
  }
  finalBalance = labelValue(rows, /^balance:$/i) ?? finalBalance;
  const currency = /Account:[^(]*\(\s*([A-Z]{3})\b/.exec(text)?.[1];
  return { format: "mt5", trades, balanceOps, currency, finalBalance, warnings };
}

// ---------------------------------------------------------------------------
// MetaTrader 4: "Closed Transactions" in the Detailed Statement
// ---------------------------------------------------------------------------

function parseMt4(rows: string[][], text: string, opts: ParseOptions): ImportResult | null {
  const hi = rows.findIndex((r) => {
    const n = r.map(norm);
    return n.includes("ticket") && n.includes("opentime") && n.includes("item");
  });
  if (hi < 0) return null;
  const h = rows[hi].map(norm);
  const c = {
    id: h.indexOf("ticket"),
    open: h.indexOf("opentime"),
    type: h.indexOf("type"),
    size: h.indexOf("size"),
    item: h.indexOf("item"),
    entry: h.indexOf("price"),
    sl: h.indexOf("sl"),
    tp: h.indexOf("tp"),
    close: h.indexOf("closetime"),
    exit: h.indexOf("price", h.indexOf("price") + 1),
    commission: h.indexOf("commission"),
    taxes: h.indexOf("taxes"),
    swap: h.indexOf("swap"),
    profit: h.lastIndexOf("profit"),
  };
  const trades: ImportedTrade[] = [];
  const balanceOps: BalanceOp[] = [];
  const warnings: string[] = [];
  let skipped = 0;
  for (let i = hi + 1; i < rows.length; i++) {
    const r = rows[i];
    const first = r.find((x) => x !== "") ?? "";
    if (/^(open trades|working orders|summary|closed p\/l)/i.test(first)) break;
    const type = (r[c.type] ?? "").toLowerCase();
    if (type === "balance" || type === "credit") {
      const nums = r.map(parseNum).filter((n, j) => j > c.type && Number.isFinite(n));
      const amount = nums[nums.length - 1];
      const note =
        r.slice(c.type + 1).find((x) => x !== "" && !Number.isFinite(parseNum(x))) ?? type;
      if (amount !== undefined)
        balanceOps.push({
          at: parseTime(r[c.open], opts.tzOffsetMin, opts.monthFirst),
          amount,
          note,
        });
      continue;
    }
    const side = sideOf(type);
    if (!side || /limit|stop/.test(type)) continue; // pending orders, cancelled
    if (/cancel/i.test(r.join(" "))) continue;
    const t = finish({
      ticket: `mt4-${r[c.id]}`,
      rawSymbol: r[c.item],
      side,
      lots: parseNum(r[c.size]),
      entry: parseNum(r[c.entry]),
      exit: parseNum(r[c.exit]),
      stopLoss: parseNum(r[c.sl]),
      takeProfit: parseNum(r[c.tp]),
      openedAt: parseTime(r[c.open], opts.tzOffsetMin, opts.monthFirst),
      closedAt: parseTime(r[c.close], opts.tzOffsetMin, opts.monthFirst),
      commission: parseNum(r[c.commission]) || 0,
      taxes: parseNum(r[c.taxes]) || 0,
      swap: parseNum(r[c.swap]) || 0,
      profit: parseNum(r[c.profit]),
    });
    if (valid(t)) trades.push(t);
    else skipped++;
  }
  if (skipped)
    warnings.push(`${skipped} row${skipped > 1 ? "s" : ""} couldn't be read and were skipped.`);
  const currency = /Currency:\s*([A-Z]{3})/.exec(text)?.[1];
  const finalBalance = labelValue(rows, /^balance:$/i);
  return { format: "mt4", trades, balanceOps, currency, finalBalance, warnings };
}

// ---------------------------------------------------------------------------
// CSV files: cTrader, TradingView, or any one-row-per-trade CSV
// ---------------------------------------------------------------------------

/** Header names each field is known by, across platforms (normalised: lowercase letters only). */
const ALIASES: Record<FieldKey, string[]> = {
  id: [
    "positionid",
    "tradenumber",
    "position",
    "id",
    "ticket",
    "orderid",
    "tradeid",
    "deal",
    "trade",
  ],
  symbol: ["symbol", "instrument", "market", "item", "pair", "asset", "ticker", "contract"],
  side: [
    "openingdirection",
    "marketpos",
    "direction",
    "side",
    "type",
    "action",
    "buysell",
    "tradetype",
    "dir",
  ],
  openTime: [
    "openingtime",
    "opentime",
    "entrytime",
    "timeopen",
    "opendate",
    "entrydate",
    "dateopened",
    "openedat",
    "opened",
  ],
  closeTime: [
    "closingtime",
    "closetime",
    "exittime",
    "timeclose",
    "closedate",
    "exitdate",
    "dateclosed",
    "closedat",
    "closed",
    "time",
    "date",
  ],
  entry: [
    "entryprice",
    "openprice",
    "openingprice",
    "priceopen",
    "entry",
    "averageentryprice",
    "avgentry",
  ],
  exit: [
    "closingprice",
    "closeprice",
    "exitprice",
    "priceclose",
    "exit",
    "averageexitprice",
    "avgexit",
  ],
  size: [
    "closingquantity",
    "quantity",
    "volume",
    "lots",
    "size",
    "qty",
    "amount",
    "units",
    "lotsize",
  ],
  profit: [
    "netusd",
    "net",
    "netprofit",
    "netpl",
    "netpnl",
    "pnl",
    "pl",
    "profit",
    "realizedpl",
    "realizedpnl",
    "result",
    "grossusd",
    "gross",
    "grossprofit",
  ],
  commission: ["commissions", "commission", "fees", "fee"],
  swap: ["swap", "swaps", "rollover", "financing"],
  sl: ["stoploss", "sl", "stop"],
  tp: ["takeprofit", "tp", "target"],
};

/** Best guess of which column holds each field. Starts-with matches count, exact ones win. */
export function guessMapping(headers: string[]): Mapping {
  const n = headers.map(norm);
  const used = new Set<number>();
  const map: Mapping = {};
  const order: FieldKey[] = [
    "openTime",
    "closeTime",
    "entry",
    "exit",
    "profit",
    "id",
    "symbol",
    "side",
    "size",
    "commission",
    "swap",
    "sl",
    "tp",
  ];
  for (const key of order) {
    for (const alias of ALIASES[key]) {
      let idx = n.findIndex((h, i) => !used.has(i) && h === alias);
      if (idx < 0)
        idx = n.findIndex((h, i) => !used.has(i) && alias.length > 3 && h.startsWith(alias));
      if (idx >= 0) {
        map[key] = idx;
        used.add(idx);
        break;
      }
    }
  }
  return map;
}

const canBuild = (m: Mapping) =>
  m.symbol !== undefined &&
  m.side !== undefined &&
  m.closeTime !== undefined &&
  m.entry !== undefined &&
  m.exit !== undefined &&
  (m.profit !== undefined || m.size !== undefined);

/** One trade per row, from a column mapping (cTrader and any plain CSV). */
export function buildFromMapping(
  rows: string[][],
  headerIndex: number,
  map: Mapping,
  opts: ParseOptions,
  format: FormatId = "csv",
): ImportResult {
  const trades: ImportedTrade[] = [];
  const warnings: string[] = [];
  let skipped = 0;
  const headers = rows[headerIndex].map(norm);
  const sizeHeader = map.size !== undefined ? headers[map.size] : "";
  for (let i = headerIndex + 1; i < rows.length; i++) {
    const r = rows[i];
    const get = (k: FieldKey) => (map[k] === undefined ? undefined : r[map[k]!]);
    const side = sideOf(get("side"));
    if (!side) {
      skipped++;
      continue;
    }
    const rawSymbol = get("symbol") ?? "";
    const symbol = mapSymbol(rawSymbol);
    const entry = parseNum(get("entry"));
    const exit = parseNum(get("exit"));
    const sizeCell = get("size") ?? "";
    const sizeNum = Math.abs(parseNum(sizeCell));
    // "0.10 Lots" or a lots column: lots. "10,000 EUR" / units / qty: units.
    const inLots = /lot/i.test(sizeCell) || /lot|volume/.test(sizeHeader);
    let lots = inLots ? sizeNum : undefined;
    let size = inLots ? unitsFromLots(symbol, sizeNum) : sizeNum;
    // Costs: some platforms write them negative (cTrader), some positive (NinjaTrader).
    const commission = -Math.abs(parseNum(get("commission")) || 0);
    const swap = parseNum(get("swap")) || 0;
    const profitCell = get("profit");
    const profitHeader = map.profit !== undefined ? headers[map.profit] : "";
    const dir = side === "buy" ? 1 : -1;
    let pnl: number;
    let profit: number;
    if (profitCell !== undefined && Number.isFinite(parseNum(profitCell))) {
      const p = parseNum(profitCell);
      // "Net" columns already include costs; "Gross" / "Profit" don't.
      if (/net/.test(profitHeader)) {
        pnl = p;
        profit = p - commission - swap;
      } else {
        profit = p;
        pnl = p + commission + swap;
      }
    } else {
      profit = (exit - entry) * dir * size;
      pnl = profit + commission + swap;
    }
    if (!(size > 0) && Number.isFinite(profit) && exit !== entry) {
      size = Math.abs(profit / (exit - entry)); // size from the money when it's missing
      lots = undefined;
    }
    const closedAt = parseTime(get("closeTime"), opts.tzOffsetMin, opts.monthFirst);
    const openedAt =
      map.openTime !== undefined
        ? parseTime(get("openTime"), opts.tzOffsetMin, opts.monthFirst)
        : closedAt;
    const t: ImportedTrade = {
      ...finish({
        ticket: `${format}-${get("id") || `${rawSymbol}-${get("closeTime")}-${i}`}`,
        rawSymbol,
        side,
        lots,
        size,
        entry,
        exit,
        stopLoss: parseNum(get("sl")),
        takeProfit: parseNum(get("tp")),
        openedAt,
        closedAt,
        commission,
        swap,
        profit,
        pnl,
      }),
    };
    if (valid(t)) trades.push(t);
    else skipped++;
  }
  if (skipped)
    warnings.push(
      `${skipped} row${skipped > 1 ? "s" : ""} couldn't be read as trades and were skipped.`,
    );
  if (map.openTime === undefined && trades.length)
    warnings.push(
      "The file has no open times, so each trade shows its close time as its open time.",
    );
  return { format, trades, balanceOps: [], warnings };
}

/**
 * TradingView paper trading order history: filled orders, matched first-in,
 * first-out per market into round-trip trades (partial closes split a trade).
 */
function parseTvOrders(rows: string[][], hi: number, opts: ParseOptions): ImportResult {
  const h = rows[hi].map(norm);
  const col = (k: string) => h.indexOf(k);
  type Fill = {
    side: "buy" | "sell";
    qty: number;
    price: number;
    at: number;
    fee: number;
    id: string;
    symbol: string;
  };
  const fills: Fill[] = [];
  for (let i = hi + 1; i < rows.length; i++) {
    const r = rows[i];
    if (!/fill/i.test(r[col("status")] ?? "")) continue;
    const side = sideOf(r[col("side")]);
    const qty = parseNum(r[col("qty")]);
    const price = parseNum(r[col("fillprice")]);
    const at = parseTime(
      r[col("closingtime")] || r[col("placingtime")],
      opts.tzOffsetMin,
      opts.monthFirst,
    );
    if (!side || !(qty > 0) || !Number.isFinite(price) || !Number.isFinite(at)) continue;
    fills.push({
      side,
      qty,
      price,
      at,
      fee: -Math.abs(parseNum(r[col("commission")]) || 0),
      id: r[col("orderid")] ?? String(i),
      symbol: r[col("symbol")] ?? "",
    });
  }
  fills.sort((a, b) => a.at - b.at);
  type Lot = {
    side: "buy" | "sell";
    qty: number;
    price: number;
    at: number;
    fee: number;
    id: string;
  };
  const open = new Map<string, Lot[]>();
  const trades: ImportedTrade[] = [];
  for (const f of fills) {
    const book = open.get(f.symbol) ?? [];
    let left = f.qty;
    while (left > 1e-12 && book.length && book[0].side !== f.side) {
      const lot = book[0];
      const q = Math.min(left, lot.qty);
      const dir = lot.side === "buy" ? 1 : -1;
      const profit = (f.price - lot.price) * dir * q;
      const fee = lot.fee * (q / lot.qty) + f.fee * (q / f.qty);
      trades.push(
        finish({
          ticket: `tv-${lot.id}-${f.id}`,
          rawSymbol: f.symbol,
          side: lot.side,
          size: q,
          entry: lot.price,
          exit: f.price,
          openedAt: lot.at,
          closedAt: f.at,
          commission: fee,
          swap: 0,
          profit,
        }),
      );
      lot.fee -= lot.fee * (q / lot.qty);
      lot.qty -= q;
      left -= q;
      if (lot.qty <= 1e-12) book.shift();
    }
    if (left > 1e-12)
      book.push({
        side: f.side,
        qty: left,
        price: f.price,
        at: f.at,
        fee: f.fee * (left / f.qty),
        id: f.id,
      });
    open.set(f.symbol, book);
  }
  const stillOpen = [...open.values()].reduce((n, b) => n + b.length, 0);
  const warnings = stillOpen
    ? [
        `${stillOpen} position${stillOpen > 1 ? "s were" : " was"} still open at the end of the file and isn't included.`,
      ]
    : [];
  return { format: "tv-orders", trades, balanceOps: [], warnings };
}

/**
 * TradingView balance history: one line per closed position,
 * "Close long position for symbol BINANCE:BTCUSDT at price 65000 for 0.1 units.
 *  Position AVG Price was 64000.00, currency: USD, rate: 1.000, point value: 1.000"
 * It has no open times: the trade shows at its close.
 */
function parseTvBalance(rows: string[][], hi: number, opts: ParseOptions): ImportResult {
  const h = rows[hi].map(norm);
  const col = (k: string) => h.findIndex((x) => x.startsWith(k));
  const trades: ImportedTrade[] = [];
  const balanceOps: BalanceOp[] = [];
  for (let i = hi + 1; i < rows.length; i++) {
    const r = rows[i];
    const action = r[col("action")] ?? "";
    const at = parseTime(r[col("time")], opts.tzOffsetMin, opts.monthFirst);
    const pnl = parseNum(r[col("realizedpl")] ?? r[col("realized")]);
    const before = parseNum(r[col("balancebefore")]);
    const after = parseNum(r[col("balanceafter")]);
    const m =
      /close (long|short) position for symbol (\S+) at price (\d[\d.,]*\d|\d) for (\d[\d.,]*\d|\d) units?\.? position avg price was (\d[\d.,]*\d|\d)/i.exec(
        action,
      );
    if (m) {
      const money = Number.isFinite(pnl) ? pnl : after - before;
      trades.push(
        finish({
          ticket: `tvb-${r[col("time")]}-${i}`,
          rawSymbol: m[2],
          side: m[1].toLowerCase() === "long" ? "buy" : "sell",
          size: parseNum(m[4]),
          entry: parseNum(m[5]),
          exit: parseNum(m[3]),
          openedAt: at,
          closedAt: at,
          commission: 0,
          swap: 0,
          profit: money,
          pnl: money,
        }),
      );
    } else if (/deposit|withdraw|reset|initial/i.test(action) && Number.isFinite(after - before)) {
      balanceOps.push({ at, amount: after - before, note: action });
    } else if (/commission/i.test(action) && trades.length && Number.isFinite(after - before)) {
      const last = trades[trades.length - 1];
      last.commission += after - before;
      last.pnl += after - before;
    }
  }
  const lastAfter = rows
    .slice(hi + 1)
    .map((r) => parseNum(r[col("balanceafter")]))
    .filter(Number.isFinite);
  return {
    format: "tv-balance",
    trades,
    balanceOps,
    finalBalance: lastAfter.length ? lastAfter[0] : undefined,
    warnings: trades.length
      ? ["TradingView's balance history has no open times, so each trade shows at its close time."]
      : [],
  };
}

/**
 * Tradovate's Performance export: one row per round trip, with the buy and
 * the sell fill. Whichever came first was the entry (bought first = a long).
 */
function parseTradovate(rows: string[][], hi: number, opts: ParseOptions): ImportResult {
  const h = rows[hi].map(norm);
  const col = (k: string) => h.indexOf(k);
  const o = { ...opts, monthFirst: true };
  const trades: ImportedTrade[] = [];
  let skipped = 0;
  for (let i = hi + 1; i < rows.length; i++) {
    const r = rows[i];
    const bought = parseTime(r[col("boughttimestamp")], o.tzOffsetMin, true);
    const sold = parseTime(r[col("soldtimestamp")], o.tzOffsetMin, true);
    const buy = parseNum(r[col("buyprice")]);
    const sell = parseNum(r[col("sellprice")]);
    const qty = Math.abs(parseNum(r[col("qty")]));
    const pnl = parseNum(r[col("pnl")]);
    const long = bought <= sold;
    const t = finish({
      ticket: `tradovate-${r[col("buyfillid")] ?? i}-${r[col("sellfillid")] ?? ""}`,
      rawSymbol: r[col("symbol")] ?? "",
      side: long ? "buy" : "sell",
      size: qty,
      lots: qty,
      entry: long ? buy : sell,
      exit: long ? sell : buy,
      openedAt: long ? bought : sold,
      closedAt: long ? sold : bought,
      commission: 0,
      swap: 0,
      profit: pnl,
      pnl,
    });
    if (valid(t)) trades.push(t);
    else skipped++;
  }
  return {
    format: "tradovate",
    trades,
    balanceOps: [],
    warnings: skipped
      ? [`${skipped} row${skipped > 1 ? "s" : ""} couldn't be read and were skipped.`]
      : [],
  };
}

function parseCsvFile(text: string, opts: ParseOptions): ParseOutcome {
  return parseTable(csvRows(text), opts);
}

/** Rows from a CSV or a spreadsheet: works out which platform made them. */
function parseTable(rows: string[][], opts: ParseOptions): ParseOutcome {
  if (rows.length < 2) return { kind: "error", message: "This file has no rows to read." };
  // The header is the first row with several words in it (some exports start with a title).
  const hi = rows.findIndex(
    (r) => r.filter((c) => /[a-z]/i.test(c) && !Number.isFinite(parseNum(c))).length >= 3,
  );
  if (hi < 0) return { kind: "error", message: "We couldn't find the column names in this file." };
  const n = rows[hi].map(norm);
  if (n.includes("fillprice") && n.includes("status") && n.includes("side"))
    return { kind: "ok", result: parseTvOrders(rows, hi, opts) };
  if (n.includes("buyprice") && n.includes("sellprice") && n.includes("boughttimestamp"))
    return { kind: "ok", result: parseTradovate(rows, hi, opts) };
  if (n.includes("marketpos") && n.includes("entryprice")) {
    const guessNt = guessMapping(rows[hi]);
    if (canBuild(guessNt))
      return {
        kind: "ok",
        result: buildFromMapping(rows, hi, guessNt, { ...opts, monthFirst: true }, "ninjatrader"),
      };
  }
  if (n.some((x) => x.startsWith("balancebefore")) && n.includes("action")) {
    const res = parseTvBalance(rows, hi, opts);
    // Newest first in the file: the first row's balance is the final one.
    return { kind: "ok", result: res };
  }
  const guess = guessMapping(rows[hi]);
  const ctrader =
    n.includes("openingdirection") ||
    (n.some((x) => x.startsWith("openingtime")) && n.some((x) => x.startsWith("closingtime")));
  if (canBuild(guess))
    return {
      kind: "ok",
      result: buildFromMapping(rows, hi, guess, opts, ctrader ? "ctrader" : "csv"),
    };
  return { kind: "needs-mapping", headers: rows[hi], rows, headerIndex: hi, guess };
}

/**
 * Rows from a spreadsheet (MetaTrader's Excel report, or any trade list):
 * MetaTrader's layout goes through the same reader as its HTML report.
 */
export function parseRows(rows: string[][], opts: ParseOptions): ParseOutcome {
  const text = rows.map((r) => r.join(" ")).join(" ");
  const mt = parseMt5(rows, text, opts) ?? parseMt4(rows, text, opts);
  if (mt) {
    if (!mt.trades.length)
      return { kind: "error", message: "We read the file but found no closed trades in it." };
    return { kind: "ok", result: mt };
  }
  const out = parseTable(rows, opts);
  if (out.kind === "ok" && !out.result.trades.length)
    return { kind: "error", message: "We read the file but found no closed trades in it." };
  return out;
}

/** Read a file's text: works out the format and returns the trades (or asks for a mapping). */
export function parseImport(text: string, opts: ParseOptions): ParseOutcome {
  const looksHtml = /<\s*(html|table|tr)\b/i.test(text.slice(0, 20_000));
  if (looksHtml) {
    const rows = htmlRows(text);
    const res = parseMt5(rows, text, opts) ?? parseMt4(rows, text, opts);
    if (!res)
      return {
        kind: "error",
        message:
          "We couldn't find a trade table in this file. From MetaTrader 5, save History > Report > HTML; from MetaTrader 4, Account History > Save as Detailed Report.",
      };
    if (!res.trades.length)
      return { kind: "error", message: "We read the file but found no closed trades in it." };
    return { kind: "ok", result: res };
  }
  const out = parseCsvFile(text, opts);
  if (out.kind === "ok" && !out.result.trades.length)
    return { kind: "error", message: "We read the file but found no closed trades in it." };
  return out;
}

// ---------------------------------------------------------------------------
// Summary for the preview
// ---------------------------------------------------------------------------

export type ImportSummary = {
  trades: number;
  wins: number;
  net: number;
  costs: number;
  from: number;
  to: number;
  markets: { symbol: string; trades: number; net: number }[];
  deposits: number;
  withdrawals: number;
  /** What the account most likely started with (first deposit, or worked back from the end). */
  startingBalance: number;
  /** Deposits and withdrawals not already in the starting balance. */
  laterFlows: { at: number; amount: number }[];
};

export function summarize(r: ImportResult): ImportSummary {
  const t = [...r.trades].sort((a, b) => a.closedAt - b.closedAt);
  const net = t.reduce((s, x) => s + x.pnl, 0);
  const by = new Map<string, { trades: number; net: number }>();
  for (const x of t) {
    const m = by.get(x.symbol) ?? { trades: 0, net: 0 };
    m.trades++;
    m.net += x.pnl;
    by.set(x.symbol, m);
  }
  const ops = [...r.balanceOps].sort((a, b) => a.at - b.at);
  const deposits = ops.filter((o) => o.amount > 0).reduce((s, o) => s + o.amount, 0);
  const withdrawals = ops.filter((o) => o.amount < 0).reduce((s, o) => s - o.amount, 0);
  const firstTrade = t[0]?.openedAt ?? Infinity;
  const before = ops
    .filter((o) => o.at <= firstTrade && o.amount > 0)
    .reduce((s, o) => s + o.amount, 0);
  let startingBalance = before;
  // Deposits before the first trade are the start; everything else moves the balance later.
  let laterFlows = ops
    .filter((o) => !(o.at <= firstTrade && o.amount > 0))
    .map((o) => ({ at: o.at, amount: o.amount }));
  if (!(startingBalance > 0)) {
    laterFlows = ops.map((o) => ({ at: o.at, amount: o.amount }));
    startingBalance =
      r.finalBalance !== undefined ? r.finalBalance - net - (deposits - withdrawals) : 0;
  }
  if (!(startingBalance > 0)) startingBalance = Math.max(1000, Math.round(Math.abs(net) * 2));
  return {
    trades: t.length,
    wins: t.filter((x) => x.pnl > 0).length,
    net,
    costs: t.reduce((s, x) => s + x.commission + x.swap, 0),
    from: t[0]?.closedAt ?? 0,
    to: t[t.length - 1]?.closedAt ?? 0,
    markets: [...by.entries()]
      .map(([symbol, v]) => ({ symbol, ...v }))
      .sort((a, b) => b.trades - a.trades),
    deposits,
    withdrawals,
    startingBalance,
    laterFlows,
  };
}

/**
 * Dollars at risk when the trade opened (1R), from the broker's own money:
 * the profit per point of price times the stop distance. Right for any
 * market and currency (JPY pairs, indices), unlike working it out from units.
 */
export function importedRiskUsd(t: ImportedTrade): number | undefined {
  if (t.stopLoss === undefined) return undefined;
  const move = t.exit - t.entry;
  if (Math.abs(move) < 1e-12 || !Number.isFinite(t.profit) || t.profit === 0) return undefined;
  const perPoint = Math.abs(t.profit / move);
  const risk = Math.abs(t.entry - t.stopLoss) * perPoint;
  return risk > 0 ? risk : undefined;
}
