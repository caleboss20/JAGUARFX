# Vela phase 4: its tools and indicators, in our menus

11 December 2026. This works when the Vela chart is on. That chart is still **off by default**: open `/chart-lab` and tick **Use this chart on the Trade page (this device only)**.

## Drawing tools

Our icons and menus stay the same. 54 of them now pick up Vela's own tool, and 23 tools only Vela has were added to the same menus: fair value gap, order block, liquidity level, six harmonic patterns, more Fibonacci, comment, signpost, magnifier and others.

Still drawn by our own layer:

- Vela has no version: supply and demand zones, premium and discount, arrow marker, triangle pattern, three drives, Elliott WXY, forecast, bars pattern, ghost feed, sector, anchored volume profile, price range, date range.
- Long and short boxes: they fill in the order panel and use your risk per trade.
- Emoji stickers and the quick ruler.

Drawings are saved in the same list as before (`jaguar-drawings-<market>`) as `"vela"` entries holding Vela's record (`vela-drawings.ts`). So undo, the object tree, copy and paste, hide, lock, delete and cloud save treat both kinds alike. The classic chart, Hunt and the journal show a converted version. They leave out drawings only Vela has, and Elliott waves drawn with Vela.

## Indicators

All 105 of Vela's indicators are in the Indicators menu, each with a plain line of explanation and Vela's settings window (`vela-indicators.ts`). Our own 20 still draw if they were already on the chart.

## Checked, in a separate browser with throwaway data

- All 79 of Vela's drawing tools place on the chart (polyline and path finish with a double-click).
- From our menus: draw, move, delete, undo and redo across both kinds, lock, hide, object tree, eraser, right-click menu, copy and paste, text, reload, then the classic chart.
- All 105 indicators load without errors. Saving, hiding, settings and removing were tried on a few.

## Fixed on the way

On the classic chart, a drawing point that fell between two candles jumped to the left edge. This happened when a line drawn on 5m was viewed on 1h.

## Not done

- Not every tool was tried through our own menu, and not in a replay or with four charts.
- The Vela-only drawings don't appear in journal pictures.
- Copying a position box from Vela into the order panel: its position tool isn't offered for that reason.
