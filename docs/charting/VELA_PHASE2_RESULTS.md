# Vela phase 2: test page results

11 Dec 2026. Vela 0.11.2, on Jaguar's own live prices. The page is `/chart-lab`: linked from nowhere and hidden from search engines. The Trade page still runs on the old chart and downloads none of Vela.

## Short answer

Go ahead to phase 3. The two riskiest parts, draggable trade lines and drawings that can be selected through a box, both work. The price is a bigger download.

## What was tested in the browser

| Test | Result |
|---|---|
| Live BTC and EUR/USD from our own sources | Works |
| Live candles against Binance's official ones | Three closed 5-second candles compared: all values the same |
| Timeframes, including custom 7m and 3M | Work (5s, 1m, 5m, 7m, 1h, 1D and 3M tried) |
| Jaguar colours, light and dark | Work, and follow the theme button |
| Draggable stop line | Works, and stays at its price while zooming |
| Trend line under a premium and discount box | Clicking the line through the box selects it, and Delete removes it |
| That box on 1h, then 5m | Shading fades when the box covers most of the screen; labels hide when it's off screen |
| Scrolling back | Loads 1,000 older candles at a time, up to 10,000. The old chart stops at 500 |
| Opening and closing four charts, eight times | Every extra connection closed. Memory stayed between 31 and 40 MB |
| Speed on this computer | 60 frames a second with four charts open |
| Download | 408 KB compressed, only on this page. The old library is about 64 KB |

Automated: 15 tests for candle checks, merging, the next candle starting, uneven delivery, paging, and unknown or hostile market names.

## Fixed on the way

- Vela doesn't load older candles when you scroll back. Our chart component asks for them, one load at a time.
- Vela kept the volume strip when switching from crypto to forex. Forex has no real volume, so the strip is now crypto only.

## Not tested yet

- A slow laptop or a slow connection, where the bigger download matters most.
- Hours of live prices without a break.
- Touch screens, and moving the stop line with the keyboard.
- Saved drawings carried over from the old chart, and indicator values against ours.

## Known limits

- **EUR/USD on 1h stops about 720 candles back**, where our own forex route stops sending older ones. The old chart never showed this because it only loads 500. Fixing it means changing the forex route, which needs approval.
- Only the stop line exists. Entry, target, order tags and trade markers are phase 3 and 4 work.
- White on amber has low contrast, and Vela warns about it in the console. It's Jaguar's chosen style, so it stays.

## How it's built (`src/features/charting`)

- `bars.ts`: checks every candle from outside and drops broken ones.
- `jaguar-provider.ts`: gives Vela our history. Only Jaguar's listed markets are accepted.
- `live-candles.ts` and `playback.ts`: one shared live connection per market and timeframe, played smoothly.
- `frame-layer.ts`: passes on where prices sit on screen, so our own lines follow the chart.
- `premium-discount.ts`: our box as a Vela drawing tool.
- `components/vela-chart.tsx`: the chart. `components/chart-lab.tsx`: the test page only.

## Phase 3, for approval

Put Vela on the Trade page behind a switch that is off by default, so both charts can be compared on the same trades:
1. Entry, stop, target, pending order and alert lines, dragged through the trading engine's own actions.
2. Trade markers, the candle countdown, chart types and your saved chart settings.
3. Everything else on the Trade page stays as it is.

The old chart goes only after the new one passes the full test plan.
