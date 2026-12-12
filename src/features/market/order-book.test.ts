import { describe, expect, it } from "vitest";
import { buyShare, formatSize, ladderRows, orderForLevel, readDepth } from "./order-book";

const msg = {
  lastUpdateId: 1,
  bids: [
    ["100.0", "2"],
    ["99.5", "1"],
    ["99.0", "9"],
  ],
  asks: [
    ["100.5", "1"],
    ["101.0", "2"],
    ["101.5", "1"],
  ],
};

describe("reading Binance's order book", () => {
  it("reads a sane book", () => {
    const book = readDepth(msg)!;
    expect(book.bids[0]).toEqual({ price: 100, size: 2 });
    expect(book.asks[0]).toEqual({ price: 100.5, size: 1 });
  });
  it("drops levels with nothing waiting", () => {
    const book = readDepth({
      ...msg,
      bids: [
        ["100", "0"],
        ["99", "3"],
      ],
    })!;
    expect(book.bids).toEqual([{ price: 99, size: 3 }]);
  });
  it("refuses anything odd: text, negatives, wrong order, crossed book, wrong shape", () => {
    expect(readDepth(null)).toBeNull();
    expect(readDepth("hello")).toBeNull();
    expect(readDepth({ ...msg, bids: [["abc", "1"]] })).toBeNull();
    expect(readDepth({ ...msg, bids: [["-5", "1"]] })).toBeNull();
    expect(
      readDepth({
        ...msg,
        bids: [
          ["99", "1"],
          ["100", "1"],
        ],
      }),
    ).toBeNull();
    expect(readDepth({ ...msg, bids: [["102", "1"]] })).toBeNull(); // bid above ask
    expect(readDepth({ ...msg, asks: [] })).toBeNull();
    expect(readDepth({ ...msg, asks: "x" })).toBeNull();
  });
  it("keeps at most the levels asked for", () => {
    expect(readDepth(msg, 2)!.bids).toHaveLength(2);
  });
});

describe("the ladder", () => {
  const book = readDepth(msg)!;
  it("lists asks high to low, then bids high to low", () => {
    expect(ladderRows(book).map((r) => r.price)).toEqual([101.5, 101, 100.5, 100, 99.5, 99]);
  });
  it("sizes bars against the largest level and calls out big orders", () => {
    const rows = ladderRows(book);
    const wall = rows.find((r) => r.price === 99)!;
    expect(wall.share).toBe(1);
    expect(wall.big).toBe(true); // 9 against a typical 1 or 2
    expect(rows.find((r) => r.price === 100)!.big).toBe(false);
  });
  it("says how much of the book is buyers", () => {
    expect(buyShare(book)).toBeCloseTo(12 / 16);
  });
});

describe("clicking a level", () => {
  const quote = { bid: 100, ask: 100.5 };
  it("buy below the price is a limit, above is a stop", () => {
    expect(orderForLevel("buy", 99, quote)).toBe("limit");
    expect(orderForLevel("buy", 101, quote)).toBe("stop");
  });
  it("sell above the price is a limit, below is a stop", () => {
    expect(orderForLevel("sell", 101, quote)).toBe("limit");
    expect(orderForLevel("sell", 99, quote)).toBe("stop");
  });
});

describe("sizes on the ladder", () => {
  it("stay short", () => {
    expect(formatSize(0.0042)).toBe("0.0042");
    expect(formatSize(2.4161)).toBe("2.416");
    expect(formatSize(18.33)).toBe("18.3");
    expect(formatSize(1234)).toBe("1.2K");
    expect(formatSize(3_400_000)).toBe("3.4M");
  });
});
