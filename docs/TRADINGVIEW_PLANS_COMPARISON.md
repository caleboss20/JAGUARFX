# Jaguar against TradingView's paid plans (13 Dec 2026)

The founder asked which features of TradingView's Essential, Plus, Premium
and Ultimate plans Jaguar already has. Checked against Jaguar's code on
13 Dec 2026, and TradingView's pricing page as the founder pasted it.
Jaguar is free; everything it has is for everyone.

**Have** = built. **Part** = something close, not the same. **No** = not built.

## Charts

| TradingView                                   | Plans                 | Jaguar                                                                                                    |
| --------------------------------------------- | --------------------- | --------------------------------------------------------------------------------------------------------- |
| Charts per tab (2 / 4 / 8 / 16)               | Essential to Ultimate | **Have:** up to 8 charts per screen, like Premium (capped at 8 on 13 Dec 2026 while layouts are polished) |
| Saved chart layouts                           | 5 to unlimited        | **Have:** saved layouts                                                                                   |
| Unlimited drawings                            | Essential and up      | **Have:** no limit                                                                                        |
| Custom intervals (7m, 45m...)                 | Essential and up      | **Have:** custom timeframes                                                                               |
| Second intervals                              | Plus and up           | **Part:** 1-second candles for crypto (Binance has them); forex starts at 1 minute                        |
| Tick-based intervals                          | Premium and up        | **No**                                                                                                    |
| Bar replay                                    | Essential and up      | **Have:** replay and two backtesters (by hand, and rules over history)                                    |
| Range bars, price-based charts, spread charts | Essential and up      | **No:** candles, hollow, Heikin Ashi, bars, line, area and the whiteboard                                 |
| Chart data export                             | Essential and up      | **Part:** your trades and journal to Excel, CSV, Word and PDF, and a chart picture                        |

## Technical analysis

| TradingView                              | Plans                 | Jaguar                                                                           |
| ---------------------------------------- | --------------------- | -------------------------------------------------------------------------------- |
| Indicators per chart (5 / 10 / 25 / 50)  | Essential to Ultimate | **Have:** up to 30 per chart, between Premium and Ultimate                       |
| Volume profile                           | Essential and up      | **Have:** visible-range volume profile                                           |
| Auto chart patterns                      | Essential and up      | **Part:** you draw patterns by hand; Hunt spots when your own past setups repeat |
| Volume footprint, time price opportunity | Premium and up        | **No**                                                                           |
| Options volume profile, expected move    | Plus and up           | **No:** Jaguar has no options                                                    |
| Indicators on indicators, volume candles | Essential and up      | **No**                                                                           |

## Alerts, screeners, data, AI

| TradingView                          | Jaguar                                                                                              |
| ------------------------------------ | --------------------------------------------------------------------------------------------------- |
| Price alerts (20 to 1,000)           | **Have:** price alerts on the chart and in the side panel; phone alerts from Hunt (5 setups each)   |
| Technical and multi-condition alerts | **Part:** Hunt watches your setups; no indicator alerts yet                                         |
| Screeners                            | **No:** Jaguar trades a fixed list of markets, so there's little to screen                          |
| Historical bars (10K to 40K)         | **Have:** as far back as Binance and our forex feeds give                                           |
| Real-time data                       | **Have** for crypto (Binance) and four forex pairs (Kraken); the rest comes from free, slower feeds |
| AI (Copilot, AI screener, MCP)       | **No:** AI comes after the security work (IDEAS.md section 11)                                      |
| Web, desktop, mobile apps            | **Part:** web only; the trading screen needs 768px or wider                                         |

## What Jaguar has that TradingView's plans don't

Prop-firm challenge practice, guardrails (daily loss and trade limits), a
journal with reviews and Mirror, Hunt, the trading plan with a checklist on
the Trade screen, partial take-profits explained, and the referee that
checks your trades against real prices.

## Worth building next, from this list

1. Indicator alerts (RSI crosses 70, price crosses a moving average): the
   most useful missing piece for beginners.
2. Range bars or Renko: a different way to see the price, cheap to add.
3. Chart data export (the candles as CSV).
