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
