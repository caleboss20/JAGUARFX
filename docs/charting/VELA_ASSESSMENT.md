# Vela phase 1: assessment and security audit

11 December 2026. No app code was changed for this. It is based on our source code and on the real `@luxalgo/vela` 0.11.2 package and its docs, read outside the project. Nothing has been drawn on screen yet: that is phase 2.

## Short answer

**Go ahead with phase 2.** Vela can replace our chart engine and keep Jaguar's layout, theme and market data. Nothing found blocks it. The real costs are a bigger download, a young library, 13 drawing tools to rebuild, and careful work on the trade lines.

Use the **bare chart** (`new Vela(...)`), not Vela's workspace. Jaguar keeps its own toolbar, menus and panels.

## 1. What we have today

| Part | Where |
|---|---|
| Main chart: candles, live updates, replay, trade lines, markers | `trade-chart.tsx` (2,500 lines) |
| Our own drawing tools, drawn over the chart | `drawing-layer.tsx` (3,800 lines), `drawings-store.ts` |
| 20 indicators and 6 chart types | `use-chart-studies.ts`, `chart-studies.ts`, `indicators.ts` |
| Best and worst hours shading | `hours-shade.ts` |
| Hunt and journal replay charts, which also use our drawing layer | `hunt-chart.tsx`, `trade-replay-chart.tsx` |

Six source files import lightweight-charts. The Trade page, both backtest charts and the split layouts all use `TradeChart`, so replacing what is inside it covers most of the app.

## 2. How prices reach the chart

- **History:** crypto goes from the browser to Binance. Forex goes through our `/api/forex/candles`.
- **Live crypto:** each open chart opens its own Binance connection. A buffer plays trades out smoothly, because they arrive in bursts.
- **Live forex:** the shared `live-store.ts`.
- **Custom timeframes** (7m, 5s, 3M): built on our side from smaller candles.

**Proposed:** our sources, then a Jaguar adapter, then Vela. The adapter is one Vela `DataProvider`:

| Vela asks for | We answer with |
|---|---|
| `getBars` | Our existing history loading and custom timeframe merging, then checked |
| `subscribe` | Our live candle code with the smoothing buffer, moved out of the component and shared between charts |
| `listSymbols` | Our own fixed market list |

The sources stay the same. Vela's bundled providers are not imported. Vela reads candle times in milliseconds and understood each of the timeframe formats I tried, seconds and months included (checked by running its code).

## 3. Our features on Vela

| Feature | On Vela |
|---|---|
| Candles, Heikin Ashi, bars, line, area, hollow | Built in |
| Our 20 indicators | All have a built-in version, out of more than 80. Settings must be mapped and values compared with ours |
| Log scale, synced crosshair | Built in. New for us |
| Replay | Built in. It keeps going when you change timeframe; ours stops |
| Split charts | Keep our layout and sync the charts ourselves |
| Best and worst hours | Built in as shaded bands |
| Draggable entry, stop, target and alert lines | **Build ourselves**, as a layer over the chart. Vela gives the price-to-pixel positions. First thing to prove in phase 2 |
| Buy and sell markers | **Build ourselves** in the same layer |
| Backtest chart | Needs a test: Vela's replay, or our own reveal of candles |
| Jaguar icon at the start, name on the background | Possible with our own layer |
| Pine Script | Not included, see licences |

### Drawing tools

Vela has 79. **Recommended: use Vela's tools** rather than carrying over our 3,800 lines. They already cover several things on the build list: text size and colour, resizing a box from any side, saved styles, choosing which timeframes show a drawing, fair value gap, order block and liquidity.

These 13 of ours have no direct match and would be rebuilt with Vela's custom tool API:
- supply zone, demand zone, premium and discount
- price range, date range (Vela has both in one tool)
- anchored volume profile, position forecast, bars pattern, ghost feed
- sector, three drives, triangle pattern, Elliott WXY

Also needed: a converter for drawings people already saved, with the old copy kept, and "Use in order" on the long and short box.

**Not proven:** whether Vela fixes drawings looking huge on lower timeframes, or selecting a line under a box. Both get tested in phase 2.

## 4. Licences

| Package | Licence | Use it? |
|---|---|---|
| `@luxalgo/vela` 0.11.2, `@luxalgo/vela-ui` | Apache-2.0 | Yes |
| The 37 other packages it installs | MIT or Apache-2.0 | Yes |
| `@luxalgo/vela-pinets`, `pinets` (Pine Script) | AGPL-3.0 | **No**, not without legal advice |

**The credit:** every page or screen that shows a Vela chart must show a visible Vela credit. The small logo on the chart covers it. We may move or restyle it, or remove it only if "Vela" with a link appears elsewhere on that same screen. A footer on another page, as we do for TradingView now, is not enough.

This is my reading of the licence files, not legal advice.

## 5. Security audit

### How outside data flows, and the AI question
Binance, Kraken, Yahoo and news data reach our charts, pages and server routes. **No AI model, tool-calling or code-running path exists in Jaguar**, so exchange text cannot instruct an AI today. The warning (Snyk W011) is about Vela's Hyperliquid provider, whose `listSymbols()` returns names that outside people can create. We won't import it.

### What I found

| # | Finding | Level | Fix |
|---|---|---|---|
| 1 | Candle replies are trusted as they arrive, in `candles-client.ts` and the chart's live stream. A broken value could draw a wrong candle | Medium | Check each candle in the adapter |
| 2 | No content security policy or other security headers are set in our code | Medium | Add them as separate work, after testing that nothing breaks |
| 3 | Each chart opens its own price connection | Low | Share them in the adapter |
| 4 | Vela puts icon markup into the page as HTML | Low | Only give it our own icons, never text from outside |
| 5 | Vela is young and changes often | Low | Pin the exact version and read the changelog before updating |

### What looked fine
- Symbol names in the parts of Vela I checked are written as plain text, and HTML in its event popups is cleaned first.
- I found no `eval`, no tracking, and no network calls in Vela's core. Network addresses for prices are only in the optional providers.
- `npm audit` reports no known problems in Vela's packages.
- Our markets are a fixed list, and our forex route rejects unknown ones.
- The server watcher needs a secret, and saved data is protected per account by row-level security.
- `.env.local` is not in git.

This was a read of the code, not a penetration test. I didn't have Snyk's own report.

### Proposed protections
1. **Candles:** numbers only, high and low consistent with open and close, sensible times, sorted, no duplicates. Bad candles are dropped and logged.
2. **Names:** only symbols on our list. If we ever take outside names, limit their length, remove control and hidden characters, and always show them as plain text. Real HIP-3 names such as `xyz:TSLA` must still pass.
3. **Future AI:** outside data is passed as data, never as instructions. Keys stay on the server, only named actions are allowed, permissions are checked on the server, and every trade needs your approval.

## 6. Risks

| Risk | What we do |
|---|---|
| **Bigger download:** about 400 KB compressed for Vela, against about 64 KB now | Load it only on pages with a chart, and measure it in phase 2. It matters on slow connections |
| Draggable trade lines don't feel right | Prove them first, before anything else |
| Saved drawings convert badly | Convert a copy and keep the original |
| Indicator values differ from ours | Compare the numbers in tests |
| A Vela update breaks us | Keep all Vela code behind our own chart module |
| Vela is abandoned or changes direction | The same module lets us switch engine again |

## 7. Test plan

- **Adapter (automated):** sorted, no duplicates, right times, custom timeframes, weekend gaps, broken values, a new candle starting, and nothing left running after switching market.
- **Security (automated):** strange symbol names, instruction-like text, hidden characters, very long values, and real HIP-3 names. Tests for AI calls and secrets come with the first AI feature, since there is nothing to test yet.
- **Indicators (automated):** our values against Vela's on the same candles.
- **Trade lines:** entry, stop and target match the engine's records exactly, and dragging goes only through the engine's actions.
- **On screen:** light and dark, 768px and 1280px, one and four charts, an hour of live prices, and repeated opening and closing while watching memory.
- **Everything else:** the existing test suite, orders, replay, backtest, Hunt and the journal.

## 8. Phase 2: the test page

A separate page that isn't linked anywhere. The Trade page stays on the old chart. It must show:
1. Live BTC and EUR/USD candles from our own data, switching market and timeframe.
2. Jaguar colours in light and dark.
3. A draggable stop line.
4. One premium and discount box over a trend line, viewed on 1h and 5m.
5. The real download size and memory use.

If the trade lines or the speed don't hold up, we stop there and nothing in the app has changed.

**Needs your approval:** installing `@luxalgo/vela` 0.11.2 in the project, and adding that page with the adapter.
