# Vela phase 3: the Trade page

11 December 2026. The Trade page can now run on Vela. It is **off by default**: everyone keeps the old chart until you switch it on for a device.

## Try it

Open `/chart-lab`, tick **Use this chart on the Trade page (this device only)**, then open Trade. Untick it to go back. Trades, drawings, alerts and settings are the same on both charts.

## How it works

`src/features/charting/vela-engine.ts` answers the same calls the Trade page already made to the old chart. The toolbar, menus, order panel, drawings and indicator maths did not change. Orders and rules stay in Jaguar's engine; the chart only shows them.

| File | Job |
|---|---|
| `vela-engine.ts` | The bridge between our Trade page and Vela |
| `overlay.ts` | Order lines, price tags, entry and exit markers |
| `studies.ts` | Hands our indicator lines to Vela, and reads its candles |
| `older-history.ts` | Loads older candles as you scroll back |
| `engine-pref.ts` | The switch |

## Checked, on both charts

In a separate browser with throwaway data, mostly on a production build:

- Placed a trade, dragged its stop on the chart, replayed candles, saved a picture.
- Four charts at once: 60 frames a second on both. Memory after leaving and returning 8 times: 24 to 25 MB on Vela, 19 to 21 MB on the old chart.

On Vela only: price alert, trend line, EMA, Bollinger Bands, RSI, MACD, volume, scrolling back a month, and eight quick timeframe switches.

Compared side by side: BTC light and dark, EUR/USD, SOL, and four charts.

Fixed on the way: indicators squashing the price scale, missing history when returning to a market, SOL showing one decimal, and tags covering each other.

## Differences you will see

- Vela's logo is in the bottom left corner. Its licence requires it.
- Dates read "Dec 11" instead of "11".
- Candles are slightly thinner when many are on screen.
- In dark mode the live price tag has black text. Vela picks whichever reads better.
- Indicator guide lines (70 and 30 on the RSI) have longer dashes, and the EMA has no name tag on the price axis.

## Not done

- **Download:** the Trade page loads 1,288 KB of scripts with Vela, against 869 KB now, because both charts load while we test. It drops when the old one is removed.
- The old chart redraws a market you saw earlier instantly, from saved candles. Vela doesn't do this yet after a reload.
- Backtesting, Hunt and the journal replay still use the old chart.
- Not tried on Vela: every drawing tool one by one, saved layouts, news markers, shaded hours, partial targets, and a full trading day.
- Forex history still ends where our source ends (about 720 candles back on EUR/USD 1h).

## Next, for approval

Use it for a few days. If it feels right, the next steps are switching it on for everyone, then phase 4 (tools and overlays).
