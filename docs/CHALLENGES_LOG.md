# Jaguar: problems we hit and how we solved them

A running record of the real problems met while building Jaguar: what went
wrong, why, how it was fixed, what now stops it coming back, and what is still
open. Written for the founder's own review and for investors who want to see
how the team handles errors.

Started 12 Dec 2026, covering the work from 2 Dec 2026. **Add every new
problem here when it is solved** (newest at the top of its section).

---

## How we handle problems (the method)

1. **Inversion first.** Before shipping, we ask what would guarantee failure
   (a trader losing data, a blank page, wrong maths, a supplier vanishing, no
   connection, confused beginners) and make each one impossible. The list
   lives in `CLAUDE.md`.
2. **Find the root cause, not the symptom.** We reproduce the bug, measure it,
   and only then change code. Several "bugs" turned out to be the network or
   the test itself (see below), and we fixed the right thing.
3. **A test for every fix.** Logic lives in small pure modules with tests
   beside them (632 automated tests on 12 Dec 2026). The money maths has
   tests that check the browser and the server get the same result to the cent.
4. **A failure drill.** `npm run smoke` opens the real app in a hidden browser
   and tries to break it: damaged saved data on every page, no chart, unknown
   drawings, no internet, dragging a stop, old saved plans. Every new way to
   fail we find becomes a new check there.
5. **Never fake, never guess.** A missing price blocks an order; it is never
   made up. A damaged save reads as empty; it never crashes. User data is never
   deleted to "fix" a bug.

---

## 1. Trust: the trader's data and money

| Problem                                                                | What the trader saw                                                                                                          | Root cause                                                                                                                                       | How we fixed it                                                                                                                                                             | What guards it now                                                                   |
| ---------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| **Typed notes reset, replays jumped back to "now"** (11 Dec)           | Writing a journal note or running a backtest replay, the text or position suddenly went back                                 | Cloud sync pulled an older copy from the server while the trader was typing, then reloaded the page. Push and pull ran at the same time (a race) | Push and pull now take turns in a queue; the trader's newer edits always win; the page never reloads while you type, only when free                                         | A test reproduces the race; `cloud-sync.ts` comments explain the rule                |
| **Damaged saved data broke pages** (11 Dec)                            | A page could go blank if a saved value was odd or half-written                                                               | Code trusted what was in browser storage                                                                                                         | Every saved value is read through one safe reader (`src/lib/stored.ts`): damaged data becomes empty, never a crash. Unknown drawings and indicators are kept, never dropped | Smoke check "damaged saved data: every page still opens"                             |
| **An old or partial trading plan crashed the Trade screen** (12 Dec)   | Trade page error for someone with a plan saved by an older version                                                           | New plan fields were read without defaults                                                                                                       | `completePlan` fills any missing field, so an old plan always reads complete                                                                                                | Smoke check "an old or partial saved plan doesn't break the Trade page"              |
| **Exit marker in the wrong place on a trade closed in parts** (11 Dec) | The journal's exit mark didn't match where the profit was taken                                                              | Partial take-profits were drawn as one exit                                                                                                      | Each part has its own exit mark at its exact price; the journal explains each part ("partsStory")                                                                           | Tests in `trade-parts.ts`                                                            |
| **Closed-trade view showed an average exit** (12 Dec)                  | A trade closed half at TP 1 and half at TP showed one "Exit" line between the two, and the exit dot floated above the candle | The review view drew the average of the parts, a price nothing happened at                                                                       | One line and one dot per exit, each at its real price, with the reason: "Part 1 · 50% +$120.00", then "TP hit +$225.00" (`exitMarks` in `trade-parts.ts`)                   | Tests in `trade-parts.test.ts`; checked on screen                                    |
| **A slow connection could fake a result** (5 Dec)                      | Risk of a stop or target firing on stale prices                                                                              | Live prices stop arriving but the app kept going                                                                                                 | Orders and closes wait for real prices ("Prices delayed. Your trades wait for live prices"); missed minutes are replayed from real candles afterwards                       | Smoke check "no connection: saved candles show, with a note"                         |
| **Stops and targets while the tab is closed** (built 5–11 Dec)         | Without it, a stop would only fire when you came back                                                                        | A browser app only runs while open                                                                                                               | The same rules run in three places: live (`paper-engine.ts`), catch-up when you return (`catch-up.ts`), and the server every minute (`server-watch.ts` via `/api/watch`)    | Tests check the app and the server close the same trade at the same price and amount |

## 2. Money maths (cross pairs, 12 Dec)

**The challenge.** Pairs like GBP/JPY have no US dollar in them. Profit is in
yen, but the account is in dollars, so every amount (profit, size for your
risk, margin, fees, swaps) needs a second live price (USD/JPY). Get it wrong
and trust is gone.

**How we solved it.**

- One conversion rule (`quoteToUsd` in `symbols.ts`) for every place money is
  worked out: live trading, catch-up, the server watcher, challenge loss
  limits, both backtesters, the journal.
- Live trading uses the live helper price. Replays and backtests use the
  helper's price **at that same minute** (`trade/cross-rates.ts`), so a trade
  from March uses March's rate. A test proves the app and the server give the
  same dollar result to nine decimal places, even when today's rate differs.
- **Never guessed.** If the helper price is missing, the result is "not a
  number" by design, and every place checks for it: orders and stop changes are
  refused with a plain message, closes and swaps wait for the next price,
  equity leaves that trade out instead of showing "NaN". The last rates are
  saved on the device for up to 3 days so a reload rarely waits.
- Found while building: the server didn't store a trade's risk (1R) in dollars
  like the app did; now both do, so the journal never needs an old rate.
- **Stop out while away (12 Dec).** Live, a broker-style stop out closes the
  biggest losing trade when margin level falls below 50%, so an account can't
  go below zero. The server's watcher didn't, so a trade with no stop could
  keep losing past zero while the tab was closed. Now the server finds the
  first candle where the level fell below the line (each trade at its worst
  price in that candle), closes the biggest loser there, and carries on
  (`stop-out-replay.ts`, one shared `STOP_OUT_LEVEL`). Tested: a crash closes
  the trade near the line, not at the bottom. **Still open:** a guest's
  browser catch-up stops out on the first live price after the replay, not at
  the exact moment.
- **The three places checked against each other (12 Dec).** Fills, stops,
  targets and take-profit parts use one set of maths (`order-math.ts`,
  `take-part.ts`); a new test walks live ticks and the server's replay through
  the same split trade with breakeven and gets the same money, within a
  dollar (live closes at the first price past the stop, the replay at the stop).

## 3. Charts

| Problem                                                        | Root cause                                                                                                                             | How we fixed it                                                                                                         | Guard now                                                                                   |
| -------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| **Changing timeframe zoomed drawings in and out** (11–12 Dec)  | A box drawn on 1h covered a different share of the screen on 5m because a different stretch of time was shown                          | The chart remembers the time on screen and shows the same time on the new timeframe, loading the extra history it needs | Measured on real BTC data: 15m and 5m show the same 27 hours; drawings match within a pixel |
| **Same, on a slow connection** (12 Dec)                        | Saved candles shown while waiting could be hours old; when fresh ones arrived the view kept its _position in the list_, not the _time_ | When fresh candles replace saved ones, the kept time is shown again by time (unless the trader moved the chart)         | Code comment and test run with a 7-second Binance delay                                     |
| **Drawn lines broke into pieces** (3 Dec)                      | The editor rebuilt the drawing on every autosave; touchpad interruptions ended the line                                                | Stopped the rebuild; an interrupted stroke continues the same line                                                      | Tests                                                                                       |
| **"Object is disposed" errors leaving the Trade page** (3 Dec) | The chart was used after it was destroyed                                                                                              | Guarded every chart call on unmount                                                                                     |                                                                                             |
| **Candles never loaded in production** (2 Dec)                 | Worked locally, failed on the live site                                                                                                | Fixed the data path; added a spinner and a "Try again"                                                                  |                                                                                             |
| **Chart library replaced** (11 Dec)                            | The first library (lightweight-charts) couldn't do the tools traders expect                                                            | Moved everything to Vela, behind our own types (`chart-api.ts`) so the rest of the app never depends on it directly     | `vela-contract.test.ts` lists everything Jaguar needs from Vela                             |
| **Jumpy 1-minute candles** (investigated)                      | Looked like a chart bug                                                                                                                | Measured it: Binance delivers prices in bursts on the founder's network; the chart was right                            | Noted, nothing to change in code                                                            |

## 3a. The chart's right-click menu

| Problem                                                                      | Root cause                                                                                                                                  | How we fixed it                                                                                                                                                        | Guard now                                                                                       |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| **The bottom of the right-click menu couldn't be reached** (12 Dec, founder) | The menu grew taller than the window (Hunt added rows), had no height limit, and any mouse-wheel turn closed it, so it couldn't be scrolled | `fitMenu` (menu-fit.ts) keeps the menu inside the window and caps its height, so a tall menu scrolls inside. The wheel closes the menu only when you scroll outside it | Tests for each case; checked in a 620px-high window: every item down to "Full screen" reachable |

## 3b. Hunt (the setup watcher)

| Problem                                            | Root cause                                                                                                                                          | How we fixed it                                                                                                                                                                                                                                                                                                         | Guard now                                                                                            |
| -------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| **The same alert every 5 minutes** (12 Dec)        | A liquidity sweep stays visible for up to 3 candles, and the duplicate check compared candle times only, so each new candle counted as a new moment | The same direction on the same chart within 12 candles is one moment, whichever of your setups matched (`REPEAT_BARS`, `onePerMoment`)                                                                                                                                                                                  | Tests: next candle and 5 candles later are not new; 12 candles later or the other direction is       |
| **Alerts for every small match** (12 Dec)          | Hunt alerted on shape alone, whatever the setup had been worth                                                                                      | Each match measures last time's move in R with Hunt's own stop, counting only until that stop would have been hit (`pastReward`). It alerts only at your minimum reward-to-risk (default 1:2). Smaller matches are kept quietly, with no sound, card or chart arrow. The card says what it was worth on your usual risk | Tests for the measure, including a candle that touches both the stop and a high counting as the stop |
| **"Make it 99% sure"** (founder's request, 12 Dec) | No setup can be guaranteed; promising one would break trust                                                                                         | Hunt shows a likely win rate that only rises with proof (Wilson lower bound, 95% confidence): 10 of 10 is "likely at least 72%", 100 of 100 "96%", never 100%. An optional "only setups that have proved themselves" mode holds back setups without enough proof. Every card says "Not a guarantee"                     | Tests for the numbers and the proved-only mode                                                       |

| **One trader, several styles** (12 Dec) | The founder scalps and day trades; one global "style" setting would give half their setups the wrong rules | Each setup gets the rules of its own timeframe (`timeframes.ts`): 1m-5m scalp (12 candles), 15m-1h day trade (24), 2h+ swing (48). New setups keep 48 candles after the moment so every style can be measured | Tests per timeframe |
| **Alerts against the bigger picture** (12 Dec) | Hunt judged each timeframe alone | Top-down check: each setup's timeframe is read against the usual bigger one (5m against 1h, 15m against 4h, 4h against D). A buy into a falling bigger trend, or a sell into a rising one, is kept quietly. A sideways or unreadable trend never blocks. Can be switched off | Tests; the first version read a choppy market as "up", caught by a test and fixed with a minimum move measured in candle sizes |

| **Held-back matches counted as "missed"** (12 Dec, found in our own review) | Matches Hunt kept quietly still went into "Missed wins", "Good skips" and "Spotted", although you were never shown them | Held-back matches are left out of those numbers. "Spotted" says "N more held back", and each one says why (`whyQuiet`, `quietLine`: against the bigger trend, below your reward-to-risk, or not proved yet) and whether holding it back was right ("Held back, rightly" or "Held back, but it would have won +2R") | Tests for each reason; screen check with made-up matches |
| **Big targets** (12 Dec) | The setting stopped at 1:5 | Choices now go to 1:12. The measure has no upper limit: a 12R run without touching the stop reads 1:12 | A test with a 12R move |

| **Users compared two pictures but didn't understand them** (12 Dec, founder) | A match showed "then" and "now" charts and a % alike, with no explanation | Each match now tells its story (`hunt-story.ts`): what the trigger means (stops taken, who was trapped), how last time unfolded (how far in R, how many candles and how long, how close it came to the stop, whether it turned back later), what is happening now, the plan in prices and dollars, and a "before you go in" check worded as Yes / Careful / Unknown, never by colour alone. It ends with "N of M checks agree. Not a guarantee" | Tests for each part; screen check |

| **R:R depends on the stop, and Hunt's stop wasn't yours** (12 Dec, founder) | Hunt always measured R with its own stop (last 3 candles plus 0.05% of the price), so "1:5" might be "1:2" with the trader's real stop. The 0.05% room was also far too wide on 1m forex and far too tight on daily charts | A Hunt setting, "Where your stop goes": beyond the sweep wick (default, the founder's style), beyond the last swing (10 candles), or a fixed distance (pips on forex and gold, % on crypto). One `stopFor` is used for last time's R, your minimum, the plan, "Hunt it" on the Trade page, and the dollar amounts. Room past the wick is a tenth of an average candle. The spread now counts against every R. The plan recomputes when you change the setting, so its words and numbers agree | Tests for each rule, the spread and the plan; screen check (it caught the plan naming one stop while showing another) |

## 3c. The journal and Mirror telling the truth

| Problem                                                                     | Root cause                                                                                                                                                                                                                                                                   | How we fixed it                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | Guard now                                                                  |
| --------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| **The journal praised a trade that handed back 4R** (12 Dec, founder)       | Price reached the founder's target; they pushed the target further, price turned, and the stop closed it at +0.09R (about $8 instead of $200+). The journal said "that's the point of closing in parts": it softened the truth, and Jaguar didn't record target moves at all | Target moves are now recorded on the trade (`targetMoves`, `target-moves.ts`: when, from, to, the price then). The journal checks the candles: if price reached the target you first set and you moved it, the first lesson says so plainly, with the dollars it cost ("hoping, not planning"). A big move kept small (at least +2R, under half kept) is a warning, not praise. When moving it paid, it says "once is luck". Mirror adds "Moving your target": times moved, what it cost, what it paid, and the verdict | Tests built from the founder's own trade; Mirror tests for both directions |
| **Mirror showed habits one by one, never the whole price of them** (12 Dec) | Each habit had its own card, so a trader could shrug off each one                                                                                                                                                                                                            | One chart with two lines: what you made, and what you'd have made keeping your own rules (no revenge trades, no widened stops, no oversized risk, no trade your journal says broke the plan). A widened stop counts as the 1R you planned; a rule-breaking win is left out too and called luck                                                                                                                                                                                                                          | `discipline-curve.test.ts`                                                 |
| **Plan against action wasn't measured** (12 Dec)                            | Jaguar knew the target you set and what you took, but never compared them                                                                                                                                                                                                    | Mirror's Plan against action: the reward you first planned on winners against what you kept (moving the target never hides the gap), and each change you make once a trade is open, named with the feeling usually behind it. The Dashboard shows the share kept                                                                                                                                                                                                                                                        | `adjustments.test.ts`                                                      |
| **Tilt had no score** (12 Dec)                                              | Only quick trades after a loss were counted, inside Calm                                                                                                                                                                                                                     | A tilt score per day and per week from three signs after a loss: a fast re-entry, a size jump, carrying on after two losses in a row, with each moment in plain words                                                                                                                                                                                                                                                                                                                                                   | `tilt.test.ts`                                                             |
| **Beginners compare themselves with other traders' best days** (12 Dec)     | Social feeds show wins, never habits or losses, so beginners feel behind and force trades                                                                                                                                                                                    | Mirror's You against your past self: your last 30 days next to the 30 before (rules kept, average R, win rate, net), rules first, and it says plainly when profit came from broken rules. The risk setup before a first trade says to treat practice money like your own. The daily routine offers steps from life outside trading (prayer, study, exercise) and can hold trading until they're done                                                                                                                    | `past-self.test.ts`                                                        |

## 3d. Drawings across timeframes

| Problem                                                                     | Root cause                                                                                                                                                                                                    | How we fixed it                                                                                                                                                                                                                                                                                 | Guard now                                                                                                                                              |
| --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **A 4h trend line looked huge and messy on the 1m chart** (12 Dec, founder) | Every drawing showed on every timeframe. The Visibility setting existed but was buried in each drawing's settings, and Vela's drawings ignored it: when Vela saved a change, the timeframe choice was dropped | Each row in "Everything on this chart" has a timeframe button (All, then this timeframe and higher, then only this one), and a setting picks where new drawings show. Vela's drawings now follow the choice, keep it when saved, and a line hidden by timeframe is never saved as hidden by you | Tests for the choices and labels, for Vela keeping the choice, and for timeframe-hidden not counting as hidden; checked on screen with a 4h line on 1m |

## 4. Market data (prices)

| Problem                                                                             | What we did                                                                                                                                                                                                                                        |
| ----------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Free, reliable forex prices are hard to get.** OANDA rejected our account request | Built our own mix: Kraken (official, free) for EUR/USD, GBP/USD, AUD/USD, USD/CAD; Yahoo for the rest; every provider behind our own adapter so it can be swapped                                                                                  |
| **Forex backtests started on the wrong date** (12 Dec)                              | Providers returned the newest candles instead of those from the chosen start, and Kraken didn't hand over to Yahoo for older dates. Fixed with one window rule (`pickWindow`) and a handover (`krakenCovers`); all 17 markets checked on 5m and 1h |
| **Real gold price**                                                                 | No free licensed source. Improvised with Binance PAXG (a gold-backed token) as a stand-in, then **hid gold** until a real source is chosen, rather than show a stand-in price as real                                                              |
| **Yahoo is unofficial**                                                             | Written down as a known risk in `CLAUDE.md` and `IDEAS.md` 11j: fine for free practice, must move to a licensed feed before Jaguar takes payments                                                                                                  |

## 5. Building and shipping

| Problem                                                  | Root cause                                                                                                                                                                                        | Fix / what we keep doing                                                                                                                 |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| **Production build failures** (6 Dec and others)         | This Next.js version refuses uncached async work outside `<Suspense>`                                                                                                                             | Run the full build before every push; slow-connection overlay moved inside Suspense                                                      |
| **Hydration errors** (3–5 Dec)                           | Server and browser rendered different first screens (reading storage too early, random section effects)                                                                                           | First render reads the same snapshot on both sides; effects only after mount                                                             |
| **Flaky failure drill** (11 and 12 Dec)                  | Twice the "drag a stop" check failed. It was the test: its made-up price drifted, and later its test trade was "opened an hour ago", so the app correctly replayed that hour and the stop was hit | Fixed the test, not the app: it follows the made-up price and opens its trade "just now"; it now says _why_ a trade closed when it fails |
| **Pushes failing ("Could not resolve host github.com")** | Unstable network                                                                                                                                                                                  | Pushes retry three times automatically                                                                                                   |
| **A test file emptied by a script** (process slip)       | A file was opened for writing before being read                                                                                                                                                   | Restored from git; rule: always read before writing, edit through small scripts                                                          |
| **Browser testing needs a real sign-in**                 | The app requires an account, and passwords are never typed by the assistant                                                                                                                       | Built our own test browser scripts with a test session and made-up prices                                                                |

## 6. Product decisions made to avoid failure

- **Accounts required** (11 Dec): everyone signs up before the platform, so
  data follows the trader across devices.
- **Keep the chart clean**: new features go in menus, side panels and short
  notes, never permanent boxes over the candles.
- **Advise, never force**: every rule and guardrail is optional and editable.
- **No AGPL code**: the Pine Script add-on for Vela is not installed, because
  its licence could force Jaguar to publish its own source.
- **Supplier risk**: Vela is kept in our own copy (`vendor/vela`) so a breaking
  release or a vanished package can't stop us.

---

## Open items (could not fix yet, or not fixed yet)

| Item                                                         | Why it's open                                            | Plan                                                             |
| ------------------------------------------------------------ | -------------------------------------------------------- | ---------------------------------------------------------------- |
| Licensed forex feed                                          | Costs money; needs the founder's decision                | Before payments: Pyth Pro, Polygon, Twelve Data or a broker feed |
| Real gold price                                              | Same                                                     | Hidden until then                                                |
| Our own sign-up email sender                                 | Needs a domain and an email provider account (founder)   | Trust batch                                                      |
| Login on two devices                                         | Needs testing with real accounts (founder)               | Trust batch                                                      |
| Full security review (OWASP Top 10, content security policy) | Comes from the founder's security prompt, layer by layer | Before anything with AI, chat or sharing                         |
| Binance bursts on some networks                              | Outside our control                                      | The app copes (saved candles, waiting for real prices)           |

## What we keep doing (habits)

- Lint, all tests, the production build and the failure drill before every push.
- A test beside every new piece of logic; the three copies of the trade rules change together.
- Every new way to fail gets a smoke check.
- Measure before fixing: network, test or code?
- Never guess a price, never delete user data, never fake a result.
- Write problems and fixes into this file.
