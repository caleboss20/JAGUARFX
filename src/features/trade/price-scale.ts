/**
 * The price scale's three switches, like TradingView's: logarithmic (Alt+L),
 * percent (Alt+P) and inverted (Alt+I). Log and percent are two ways to read
 * the same axis, so turning one on turns the other off, as on TradingView.
 *
 * Saved per device under `jaguar-price-scale` (a small JSON object) and read
 * through `readPriceScale`, so a damaged value becomes the normal scale. The
 * chart applies it with `setPriceScale` (chart-api.ts). Pure; tested in
 * price-scale.test.ts.
 */
import { parseStored } from "@/lib/stored";

export const PRICE_SCALE_PREF = "jaguar-price-scale";

export type PriceScale = { log: boolean; percent: boolean; invert: boolean };

export const NORMAL_SCALE: PriceScale = { log: false, percent: false, invert: false };

export function readPriceScale(raw: string): PriceScale {
  const v = parseStored<Partial<Record<keyof PriceScale, unknown>>>(raw, {});
  const log = v.log === true;
  return { log, percent: !log && v.percent === true, invert: v.invert === true };
}

/** The scale with one switch flipped. */
export function toggleScale(s: PriceScale, which: keyof PriceScale): PriceScale {
  if (which === "invert") return { ...s, invert: !s.invert };
  if (which === "log") return { ...s, log: !s.log, percent: false };
  return { ...s, percent: !s.percent, log: false };
}
