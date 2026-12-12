/**
 * Banking one part of a split take-profit (see split-targets.ts), the same
 * way in every place trade rules run:
 *
 *   1. live prices              paper-engine.ts (takeParts)
 *   2. prices missed in the tab  paper-engine.ts catch-up, from catch-up.ts events
 *   3. the server, each minute   server-watch.ts
 *
 * Before this module the part maths lived only in (1), so a trade whose part
 * level was reached while the tab was closed ended differently. Pure: no
 * browser code; each caller passes its own fee rule.
 */
import { positionPnl } from "./order-math";
import type { Position } from "./paper-engine";

/** A trade's fee for one side: size at price (the app's or the server's rule). */
export type SideFee = (symbol: string, size: number, price: number) => number;

export type BankedPart = {
  /** The position after the part closed (smaller, with the part marked done). */
  pos: Position;
  /** Money added to the balance: the part's result after its fee. */
  net: number;
  /** The stop moved to entry (breakeven) because this was the first part. */
  breakeven: boolean;
  share: number;
  price: number;
};

/**
 * Close part `index` of `pos` at its own level, at time `at`. Null when that
 * part is already done, closed by hand, or would close the whole rest (the
 * target closes the last of it).
 */
export function bankPart(
  pos: Position,
  index: number,
  at: number,
  fee: SideFee,
): BankedPart | null {
  const part = pos.parts?.[index];
  if (!part || part.done || part.manual) return null;
  const size = Math.min((pos.startSize ?? pos.size) * part.share, pos.size);
  if (!(size > 0) || size >= pos.size - 1e-12) return null;
  const gross = positionPnl({ ...pos, size }, part.price);
  const partFee = fee(pos.symbol, size, part.price);
  const net = gross - partFee;
  // A cross pair without its helper rate: wait for the next price.
  if (!Number.isFinite(net)) return null;
  const first = !pos.parts!.some((x) => x.done);
  // Stop to breakeven after the first part, if you asked (only ever tighter).
  const breakeven =
    first &&
    !!pos.beAfterFirst &&
    (pos.side === "buy" ? pos.stopLoss < pos.entry : pos.stopLoss > pos.entry);
  const parts = pos.parts!.map((x, k) =>
    k === index ? { ...x, done: { at, price: part.price, size, pnl: net, fee: partFee } } : x,
  );
  return {
    pos: {
      ...pos,
      size: pos.size - size,
      parts,
      ...(breakeven
        ? { stopLoss: pos.entry, stopBeforeBreakeven: pos.stopLoss, levelsAt: at }
        : {}),
    },
    net,
    breakeven,
    share: part.share,
    price: part.price,
  };
}
