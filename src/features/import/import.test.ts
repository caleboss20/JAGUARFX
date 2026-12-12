/**
 * History import: every format read from a file shaped like the real export.
 * Times are read as UTC here (tzOffsetMin 0) so the numbers don't depend on
 * the machine running the tests.
 */
import { describe, expect, it } from "vitest";
import {
  buildFromMapping,
  csvRows,
  decodeBytes,
  importedRiskUsd,
  mapSymbol,
  parseImport,
  parseNum,
  parseTime,
  summarize,
  unitsFromLots,
  type ImportResult,
} from "./parse";
import { deflateRawSync } from "node:zlib";
import { htmlRows, parseRows } from "./parse";
import { xlsxRows } from "./xlsx";
import {
  NINJA_SAMPLE,
  TRADOVATE_SAMPLE,
  CTRADER_SAMPLE,
  MT4_SAMPLE,
  MT5_SAMPLE,
  PLAIN_CSV_SAMPLE,
  TV_BALANCE_SAMPLE,
  TV_ORDERS_SAMPLE,
} from "./samples";

const UTC = { tzOffsetMin: 0 };
const ok = (text: string): ImportResult => {
  const out = parseImport(text, UTC);
  if (out.kind !== "ok") throw new Error(`expected ok, got ${out.kind}`);
  return out.result;
};
const round = (n: number) => Math.round(n * 100) / 100;

describe("reading numbers, times and symbols", () => {
  it("reads numbers the way platforms write them", () => {
    expect(parseNum("1 234.56")).toBe(1234.56);
    expect(parseNum("1,234.56")).toBe(1234.56);
    expect(parseNum("1.234,56")).toBe(1234.56);
    expect(parseNum("-0.70")).toBe(-0.7);
    expect(parseNum("0,50")).toBe(0.5);
    expect(parseNum("0.10 Lots")).toBe(0.1);
    expect(parseNum("(12.50)")).toBe(-12.5);
    expect(parseNum("10,000 EUR")).toBe(10000);
    expect(Number.isNaN(parseNum(""))).toBe(true);
  });

  it("reads dates in every shape, in the chosen time zone", () => {
    const t = Date.UTC(2026, 10, 3, 9, 12, 44);
    expect(parseTime("2026.11.03 09:12:44", 0)).toBe(t);
    expect(parseTime("2026-11-03 09:12:44.000", 0)).toBe(t);
    expect(parseTime("03/11/2026 09:12:44", 0)).toBe(t); // day first
    expect(parseTime("11/13/2026 09:12:44", 0)).toBe(Date.UTC(2026, 10, 13, 9, 12, 44)); // month first when it must be
    expect(parseTime("2026.11.03 09:12:44", 120)).toBe(t - 2 * 3_600_000); // a UTC+2 server
    expect(parseTime("2026-11-03T09:12:44Z", null)).toBe(t);
  });

  it("maps broker symbols to Jaguar's markets", () => {
    expect(mapSymbol("EURUSD.r")).toBe("EUR_USD");
    expect(mapSymbol("eurusdm")).toBe("EUR_USD");
    expect(mapSymbol("#EURUSD")).toBe("EUR_USD");
    expect(mapSymbol("OANDA:EUR_USD")).toBe("EUR_USD");
    expect(mapSymbol("XAUUSD+")).toBe("XAU_USD");
    expect(mapSymbol("GOLD")).toBe("XAU_USD");
    expect(mapSymbol("BTCUSD")).toBe("BTCUSDT");
    expect(mapSymbol("BINANCE:ETHUSDT")).toBe("ETHUSDT");
    expect(mapSymbol("GBPJPY.pro")).toBe("GBP_JPY"); // a Jaguar market since 12 Dec 2026
    expect(mapSymbol("US30.cash")).toBe("US30");
    expect(mapSymbol("NAS100")).toBe("NAS100");
  });

  it("turns lots into units", () => {
    expect(unitsFromLots("EUR_USD", 0.5)).toBe(50_000);
    expect(unitsFromLots("XAU_USD", 0.5)).toBe(50);
    expect(unitsFromLots("GBPJPY", 0.2)).toBe(20_000);
    expect(unitsFromLots("US30", 1)).toBe(1);
  });

  it("decodes MetaTrader 5's UTF-16 files", () => {
    const text = "<html>Positions</html>";
    const bytes = new Uint8Array(2 + text.length * 2);
    bytes[0] = 0xff;
    bytes[1] = 0xfe;
    for (let i = 0; i < text.length; i++) bytes[2 + i * 2] = text.charCodeAt(i);
    expect(decodeBytes(bytes)).toBe(text);
    expect(decodeBytes(new TextEncoder().encode("a,b"))).toBe("a,b");
  });

  it("reads CSV with quotes and semicolons", () => {
    expect(csvRows('a,"b, c",d\n1,"say ""hi""",3')).toEqual([
      ["a", "b, c", "d"],
      ["1", 'say "hi"', "3"],
    ]);
    expect(csvRows("a;b\n1,5;2")).toEqual([
      ["a", "b"],
      ["1,5", "2"],
    ]);
  });
});

describe("MetaTrader 5 report", () => {
  const r = ok(MT5_SAMPLE);

  it("finds every closed position, not the orders or deals", () => {
    expect(r.format).toBe("mt5");
    expect(r.trades).toHaveLength(7);
    expect(r.currency).toBe("USD");
  });

  it("reads each trade exactly", () => {
    const eur = r.trades[0];
    expect(eur).toMatchObject({
      ticket: "mt5-41001",
      symbol: "EUR_USD",
      rawSymbol: "EURUSD.r",
      side: "buy",
      lots: 1,
      size: 100_000,
      entry: 1.0752,
      exit: 1.0792,
      stopLoss: 1.0732,
      takeProfit: 1.0792,
      commission: -7,
      profit: 400,
      pnl: 393,
    });
    expect(eur.openedAt).toBe(Date.UTC(2026, 10, 3, 9, 12, 44));
    const gold = r.trades[1];
    expect(gold).toMatchObject({
      symbol: "XAU_USD",
      side: "sell",
      size: 50,
      entry: 2655.4,
      pnl: -503.5,
    });
    const jpy = r.trades[2];
    // USDJPY is a Jaguar market now, so it is read as USD_JPY.
    expect(jpy).toMatchObject({ symbol: "USD_JPY", swap: -12.4, profit: 1183.43 });
    expect(round(jpy.pnl)).toBe(1157.03);
    expect(r.trades[4]).toMatchObject({ symbol: "US30", lots: 1, size: 1 });
    expect(r.trades[5]).toMatchObject({ symbol: "BTCUSDT", takeProfit: undefined });
    expect(r.trades[6]).toMatchObject({ lots: 0.5, size: 50_000 }); // "0.5 / 1.00": half closed
  });

  it("reads deposits, withdrawals and the final balance", () => {
    expect(r.balanceOps.map((o) => o.amount)).toEqual([10_000, 2_000, -1_500]);
    expect(r.finalBalance).toBe(12_235.43);
    const s = summarize(r);
    expect(s.startingBalance).toBe(10_000);
    // The first deposit is the start; the later deposit and withdrawal move the balance only.
    expect(s.laterFlows.map((f) => f.amount)).toEqual([2_000, -1_500]);
    expect(round(s.net)).toBe(1735.43);
    expect(s.wins).toBe(5);
    expect(s.deposits).toBe(12_000);
    expect(s.withdrawals).toBe(1_500);
    // Start + trades + later deposits - withdrawals = the broker's own final balance.
    expect(round(s.startingBalance + s.net + 2_000 - 1_500)).toBe(r.finalBalance);
  });

  it("works out 1R from the broker's money, right for JPY pairs and indices", () => {
    expect(importedRiskUsd(r.trades[0])).toBeCloseTo(200); // 20 pips on 1 lot
    expect(importedRiskUsd(r.trades[1])).toBeCloseTo(500); // stopped out: lost exactly 1R
    expect(importedRiskUsd(r.trades[2])).toBeCloseTo(394.48, 1); // 30 JPY pips on 2 lots
    expect(importedRiskUsd(r.trades[4])).toBeCloseTo(100);
  });
});

describe("MetaTrader 4 statement", () => {
  const r = ok(MT4_SAMPLE);
  it("reads closed trades, skips cancelled orders and the totals row", () => {
    expect(r.format).toBe("mt4");
    expect(r.trades).toHaveLength(2);
    expect(r.trades[0]).toMatchObject({
      ticket: "mt4-700010",
      symbol: "GBP_USD",
      side: "buy",
      size: 50_000,
      entry: 1.271,
      exit: 1.275,
      stopLoss: 1.269,
      pnl: 196.5,
    });
    expect(r.trades[1]).toMatchObject({ symbol: "XAU_USD", side: "sell", size: 20, pnl: -201.4 });
    expect(r.balanceOps).toEqual([{ at: Date.UTC(2026, 10, 1, 8), amount: 5000, note: "Deposit" }]);
    expect(r.currency).toBe("USD");
    expect(r.finalBalance).toBe(4995.1);
  });
});

describe("cTrader history", () => {
  const r = ok(CTRADER_SAMPLE);
  it("reads net results, lots and day-first dates", () => {
    expect(r.format).toBe("ctrader");
    expect(r.trades).toHaveLength(3);
    expect(r.trades[0]).toMatchObject({
      ticket: "ctrader-88001",
      symbol: "EUR_USD",
      side: "buy",
      lots: 0.3,
      size: 30_000,
      pnl: 86.4,
      profit: 90,
      commission: -3.6,
    });
    expect(r.trades[0].openedAt).toBe(Date.UTC(2026, 10, 4, 9));
    expect(r.trades[1]).toMatchObject({
      symbol: "GBP_JPY",
      side: "sell",
      size: 20_000,
      pnl: -68.21,
      swap: -0.5,
    });
    expect(r.trades[2]).toMatchObject({ symbol: "XAU_USD", size: 10 });
  });
});

describe("TradingView paper trading", () => {
  it("matches filled orders into trades, first in first out", () => {
    const r = ok(TV_ORDERS_SAMPLE);
    expect(r.format).toBe("tv-orders");
    expect(r.trades).toHaveLength(3);
    const [a, b, c] = r.trades;
    expect(a).toMatchObject({
      symbol: "BTCUSDT",
      side: "buy",
      size: 0.1,
      entry: 90_000,
      exit: 91_500,
    });
    expect(round(a.pnl)).toBe(150);
    expect(round(b.pnl)).toBe(-50);
    expect(c).toMatchObject({ symbol: "EUR_USD", side: "sell", size: 20_000 });
    expect(round(c.pnl)).toBe(100);
  });

  it("reads the balance history", () => {
    const r = ok(TV_BALANCE_SAMPLE);
    expect(r.format).toBe("tv-balance");
    expect(r.trades.map((t) => t.pnl)).toEqual([-100, 150]);
    expect(r.trades[0]).toMatchObject({ side: "buy", entry: 90_500, exit: 89_500, size: 0.1 });
    expect(r.balanceOps[0].amount).toBe(100_000);
    expect(r.finalBalance).toBe(100_050);
  });
});

describe("any other CSV", () => {
  it("asks which column is which when it can't tell", () => {
    const out = parseImport(PLAIN_CSV_SAMPLE, UTC);
    expect(out.kind).toBe("needs-mapping");
  });

  it("builds trades from the columns you chose", () => {
    const rows = csvRows(PLAIN_CSV_SAMPLE);
    const r = buildFromMapping(
      rows,
      0,
      { openTime: 0, closeTime: 1, symbol: 2, side: 3, size: 4, entry: 5, exit: 6, profit: 7 },
      UTC,
    );
    expect(r.trades).toHaveLength(2);
    expect(r.trades[0]).toMatchObject({
      symbol: "EUR_USD",
      side: "buy",
      lots: 0.5,
      size: 50_000,
      pnl: 200,
    });
    expect(r.trades[1]).toMatchObject({ symbol: "GBP_USD", side: "sell", pnl: -60 });
  });

  it("explains a file it can't use", () => {
    const out = parseImport("<html><body>Nothing here</body></html>", UTC);
    expect(out.kind).toBe("error");
  });
});

describe("the balance after an import", () => {
  it("adds deposits and withdrawals to the curve, so it ends at the broker's balance", async () => {
    const { balanceCurve } = await import("@/features/dashboard/dashboard-stats");
    const { toClosedTrades } = await import("./convert");
    const r = ok(MT5_SAMPLE);
    const s = summarize(r);
    const curve = balanceCurve(
      toClosedTrades(r),
      s.startingBalance,
      0,
      Date.UTC(2026, 11, 4),
      s.laterFlows,
    );
    expect(round(curve[curve.length - 1].balance)).toBe(r.finalBalance);
  });

  it("marks stop-loss and take-profit exits", async () => {
    const { toClosedTrades } = await import("./convert");
    const t = toClosedTrades(ok(MT5_SAMPLE));
    expect(t[0].reason).toBe("take-profit");
    expect(t[1].reason).toBe("stop-loss");
    expect(t[3].reason).toBe("manual");
    expect(t[0].id).toBe("imp-mt5-41001");
  });
});

describe("more platforms", () => {
  it("reads NinjaTrader trades, with US dates and positive commissions", () => {
    const r = ok(NINJA_SAMPLE);
    expect(r.format).toBe("ninjatrader");
    expect(r.trades).toHaveLength(2);
    expect(r.trades[0]).toMatchObject({
      ticket: "ninjatrader-1",
      symbol: "ES",
      side: "buy",
      size: 1,
      commission: -4.12,
    });
    expect(round(r.trades[0].pnl)).toBe(408.38);
    expect(r.trades[0].openedAt).toBe(Date.UTC(2026, 11, 3, 9, 31, 12)); // 3 December, not 12 March
    expect(r.trades[1]).toMatchObject({ side: "sell", size: 2 });
    expect(round(r.trades[1].pnl)).toBe(-808.24);
  });

  it("reads Tradovate round trips, long or short from which fill came first", () => {
    const r = ok(TRADOVATE_SAMPLE);
    expect(r.format).toBe("tradovate");
    expect(r.trades[0]).toMatchObject({ side: "buy", entry: 6050.25, exit: 6058.5, pnl: 41.25 });
    expect(r.trades[1]).toMatchObject({
      side: "sell",
      entry: 21500,
      exit: 21520,
      pnl: -80,
      size: 2,
    });
    expect(r.trades[1].openedAt).toBe(Date.UTC(2026, 11, 3, 13, 15));
  });

  it("reads Excel date numbers", () => {
    const serial = Date.UTC(2026, 11, 3, 9, 31, 12) / 86_400_000 + 25569;
    expect(parseTime(serial.toFixed(6), 0)).toBeCloseTo(Date.UTC(2026, 11, 3, 9, 31, 12), -3);
  });

  it("reads MetaTrader's Excel report (an .xlsx built here, both packings)", async () => {
    // The MT4 statement's rows, written into a real .xlsx: a zip of XML.
    const rows = htmlRows(MT4_SAMPLE);
    const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;");
    const col = (i: number) => String.fromCharCode(65 + (i % 26)).padStart(i >= 26 ? 2 : 1, "A");
    const sheet = `<?xml version="1.0"?><worksheet><sheetData>${rows
      .map(
        (r, ri) =>
          `<row r="${ri + 1}">${r.map((c, ci) => (c ? `<c r="${col(ci)}${ri + 1}" t="inlineStr"><is><t>${esc(c)}</t></is></c>` : "")).join("")}</row>`,
      )
      .join("")}</sheetData></worksheet>`;
    const xlsx = zip([
      { name: "[Content_Types].xml", data: Buffer.from("<Types/>"), deflate: false },
      { name: "xl/worksheets/sheet1.xml", data: Buffer.from(sheet), deflate: true },
    ]);
    const back = await xlsxRows(xlsx);
    const out = parseRows(back, UTC);
    if (out.kind !== "ok") throw new Error(out.kind);
    expect(out.result.format).toBe("mt4");
    expect(out.result.trades.map((t) => t.pnl)).toEqual([196.5, -201.4]);
  });
});

/** A minimal zip writer for the test (CRCs left at 0: the reader doesn't check them). */
function zip(files: { name: string; data: Buffer; deflate: boolean }[]): Uint8Array {
  const parts: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;
  for (const f of files) {
    const body = f.deflate ? deflateRawSync(f.data) : f.data;
    const name = Buffer.from(f.name);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(f.deflate ? 8 : 0, 8);
    local.writeUInt32LE(body.length, 18);
    local.writeUInt32LE(f.data.length, 22);
    local.writeUInt16LE(name.length, 26);
    const cd = Buffer.alloc(46);
    cd.writeUInt32LE(0x02014b50, 0);
    cd.writeUInt16LE(20, 4);
    cd.writeUInt16LE(20, 6);
    cd.writeUInt16LE(f.deflate ? 8 : 0, 10);
    cd.writeUInt32LE(body.length, 20);
    cd.writeUInt32LE(f.data.length, 24);
    cd.writeUInt16LE(name.length, 28);
    cd.writeUInt32LE(offset, 42);
    parts.push(local, name, body);
    central.push(cd, name);
    offset += local.length + name.length + body.length;
  }
  const cdBuf = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(cdBuf.length, 12);
  end.writeUInt32LE(offset, 16);
  return new Uint8Array(Buffer.concat([...parts, cdBuf, end]));
}
