# Vela phases 5 and 6: the only chart

11 December 2026. Vela draws every chart: Trade, backtest, Hunt and the journal replay. `lightweight-charts`, `/chart-lab` and the on/off setting are removed. Trades, journal, accounts, saved drawings and all the calculations are untouched.

## Checked, in a separate browser with throwaway data

- Every tool in our drawing menus draws. Fixed: the magnifier had no data.
- Saved layouts, shaded hours, bar replay, four charts, dark mode.
- Partial targets now have their own lines on the chart.
- Backtest, Hunt and journal replay.
- Slow connection: the last saved candles show, then fresh ones replace them.

## Not done

- Scripts on the Trade page are 1,272 KB, against 1,290 KB with both charts and 870 KB with the old one. Vela itself is about 330 KB, so removing the old chart saved little.
- News markers weren't checked on their own.
- Dragging order lines wasn't re-tested after the removal.
