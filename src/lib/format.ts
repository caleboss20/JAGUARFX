/**
 * Number formatting helpers for prices and percentages.
 *
 * Formatters are created once at module level (not inside components)
 * because building an Intl.NumberFormat is relatively expensive.
 */

const usd = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** Small-value assets (e.g. DOGE at $0.12) need more decimals to be useful. */
const usdPrecise = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 4,
  maximumFractionDigits: 6,
});

const percent = new Intl.NumberFormat("en-US", {
  style: "percent",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
  signDisplay: "exceptZero", // shows "+1.25%" / "-0.40%"
});

/** 64123.4 -> "$64,123.40", 0.1234 -> "$0.1234" */
export function formatPrice(value: number): string {
  return value >= 1 ? usd.format(value) : usdPrecise.format(value);
}

/** Expects a percentage like 1.25 (meaning 1.25%) -> "+1.25%" */
export function formatPercent(value: number): string {
  return percent.format(value / 100);
}

/**
 * How many decimals a price needs to be useful, by its size:
 * BTC 64,123.45 -> 2 · EUR/USD 1.08208 -> 5 · DOGE 0.12345 -> 5.
 * Used by the chart's price scale and the order panel, so they always agree.
 */
export function priceDecimals(price: number): number {
  if (price >= 10) return 2;
  // Forex is quoted to a tenth of a pip: EUR/USD 1.08208, AUD/USD 0.66276.
  if (price >= 0.01) return 5;
  return 6;
}

/** A bare price (no "$") with the right number of decimals: 64123.4 -> "64,123.40". */
export function formatQuote(price: number, decimals = priceDecimals(price)): string {
  return price.toLocaleString("en-US", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

/** Account money (balance, P&L): always 2 decimals, unlike prices. 0 -> "$0.00" */
export function formatMoney(value: number): string {
  // Round to cents first, and turn -0 into 0, so tiny losses never show as "-$0.00".
  return usd.format(Math.round(value * 100) / 100 || 0);
}
