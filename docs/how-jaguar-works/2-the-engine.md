# Part 2. The engine: what happens underneath

## The building blocks

| Piece                      | What it is                                                                                                                      |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| **Next.js 16** (React 19)  | The website and its small server routes (`src/app`). Hosted on **Vercel**, which deploys every push to `main`                   |
| **Supabase**               | Accounts (sign-in) and one database table, `user_data`, that holds each user's saved data. Also runs the minute timer (pg_cron) |
| **Vela** (`@luxalgo/vela`) | The chart library. Kept in our own copy (`vendor/vela`) so an update can't break us                                             |
| **Binance, Kraken, Yahoo** | Where prices come from (no accounts or keys needed)                                                                             |

The code is organised by feature: `src/features/<feature>` holds the real
code, `src/app` only holds thin page and route files.

## Where your data lives

1. **In your browser first.** Every feature saves to the browser
   (localStorage, keys starting `jaguar-`). That's why Jaguar is fast and
   still works on a bad connection.
2. **Copied to your account.** When you're signed in, `cloud-sync.ts` copies
   each of those keys to Supabase's `user_data` table, one row per key. On
   another device it pulls them back: when Jaguar opens, when you come back
   to its tab or window, when you click or tap in it (at most once every 3
   seconds), and every 10 seconds while it's in view (18 Dec 2026: before,
   two devices open side by side never saw each other's changes, such as a
   moved take profit). A trading account that changed elsewhere goes straight
   into the open screen (`live-keys.ts`: the engine re-reads it); anything
   else reloads the page, never while you're typing. It's a regular small
   check, not a live connection: Supabase Realtime could make it instant, but
   that needs a database change, so it waits for the founder's decision.
   With two devices open at once, both can change the same item before either
   sees the other's change. Before an item goes up, its cloud copy is checked
   (17 Dec 2026): if another device changed it since the last sync, that
   version is kept as a copy (`jaguar-sync-conflict:<key>`, synced and in the
   backup file) instead of being overwritten; for a trading account the cloud
   wins and this device's version is the one kept. Hands-on test on two
   devices: `docs/CROSS_DEVICE_TEST.md`.
3. **Each account has its own copy** (`data-owner.ts`), so two people on one
   computer don't see each other's trades.
4. **Damaged data never crashes a page.** Everything saved is read through
   `stored.ts`, which turns an odd value into "empty" instead of an error.
   User data is never deleted to fix a bug.

## How prices arrive

- **Past candles (history):** crypto comes straight from Binance to your
  browser. Forex goes through our own route `/api/forex/candles`: Kraken for
  EUR, GBP, AUD and CAD pairs, Yahoo as a fallback, Binance's PAXG standing in
  for gold.
- **Live prices:** one shared connection per source (`live-store.ts`):
  Binance WebSocket for crypto and gold, Kraken WebSocket for four forex
  pairs, and polling `/api/forex/prices` for the rest.
- **Every provider's answer is converted to our own types** at the edge, so a
  provider can be replaced without touching the rest of the app.
- **A missing price blocks an order; it is never guessed.**
- **Known risk:** Yahoo's feed is unofficial. Fine for free practice; it must
  be replaced by a licensed feed before Jaguar takes payments.

## How a candle moves on the chart

The chart (Vela) asks our adapter (`jaguar-provider.ts`) for candles. The
adapter loads history, then feeds each live price into the current candle:
the close moves, the high and low stretch, and when the minute ends a new
candle starts. On a slow connection the last saved candles show at once
(`saved-candles.ts`) with a note. Your drawings are saved per market as time
and price, never as screen positions, so they stay put when you zoom.
Prices on the chart (the price scale and the order and stop tags) use the
same format as the rest of the app, with thousands commas: 47,300.00. The
session names at the bottom start clear of the Vela logo and never overlap.

## The simulated broker (paper engine)

`features/trade/paper-engine.ts` is the broker: balance, orders, fills, stops,
targets, fees, swaps, margin, stop out and challenge rules. Pages never change
an account directly; they call its actions.

**The same trade rules run in three places, and change together:**

1. **Live**, as each price arrives (`paper-engine.ts`).
2. **Catch-up**, for prices missed while your tab was closed (`catch-up.ts`).
3. **The server**, every minute while no tab is open (`server-watch.ts`
   through `/api/watch`), so a stop still closes your trade while you sleep.

Money maths lives in one shared place (`order-math.ts`, `paper-account.ts`).
Prop-firm rules are data in `features/challenge/rules.ts`.

## The minute watcher (the server)

Every minute Supabase calls `/api/watch` with a 64-character secret. The
route asks the database for accounts with open trades (through a guarded
function that checks the secret), fetches the candles since they were last
checked, replays them through the same rules, and saves the result. It also
runs Hunt for users who aren't online and sends phone alerts.

## The trade maths audit (17 Dec 2026)

Every fill, stop, target and part was checked again across the three copies of the trade rules (live in the app, catch-up after the tab was away, the server's minute watcher). Two of them share one module, `catch-up.ts`, so a fix there covers both. Two real problems were found and fixed:

- **A limit order filled and stopped on the same candle.** While Jaguar wasn't watching, a buy limit could fill on a candle that then fell through its stop, and the trade stayed open until the next candle (and survived if price bounced back). Price has to pass the entry before it reaches a stop beyond it, so now the stop counts on the fill candle too (at the stop, or at the open if the candle opened past it). Tested in `catch-up-fill-candle.test.ts`.
- **Guardrail locks while the tab is closed.** With "lock" chosen, reaching today's loss limit, trade cap or a locked profit target holds waiting orders in the app, but the server filled them anyway: it can't see your plan or your time zone. Now each save writes today's locking limits and the bounds of your day into the account (`dayGuard`, `fill-hold.ts`), and the server holds the order at the moment it would fill. A loss the server itself books counts too. Orders are held, never cancelled. Tested in `fill-hold.test.ts`, including the real server watcher.

Checked and correct: limits fill at your price or better, stops at the market (slipping on a gap, never better), targets at the target price, stop checked first when one candle touches both, news and rollover spreads in all three places, parts and the breakeven move after the first part (only ever tighter).

## The size-up warning (18 Dec 2026)

`trade/size-after-loss.ts` compares the order's money at risk (the ticket's loss at the stop) with your latest closed trade's: what it risked from entry to stop (`riskUsd`, the same figure the journal's R uses), or what it lost when it had no stop. It speaks only when that trade lost, closed less than `AFTER_LOSS_WINDOW_MS` (2 hours) ago, and the ratio is at least `SIZE_UP_RATIO` (2×). The fix (`riskPercentBack`) divides the risk % by the exact ratio and rounds down, so it never lands a hair above the last trade's risk. Display only: the engine places the order either way.

## Your safety stop in a challenge (18 Dec 2026)

A challenge uses only the firm's rules, so your own guardrails are off there. The safety stop (`challenge/safety-stop.ts`) adds one rule you choose yourself: a daily stop and a total stop below the firm's (for example 4% and 8% when the firm fails you at 5% and 10%). It is measured exactly like the firm's rules: the daily stop from the firm's day base, the total stop from the starting balance (or from the highest balance when the firm's max loss trails), always on equity.

- **The moment it's reached** the engine records it on the challenge (`hitDay`, or `hitMax` for the total stop) and says so once. Recorded means it holds: for the rest of the firm's day, or until you change a total stop, so a bounce back can't quietly undo it.
- **Lock** stops new orders (`challengeLock`) and holds waiting orders in all three copies of the trade rules: live, the catch-up (at the minute each order would have filled) and the server's minute watcher (`safetyHoldsFill`). **Warn** only tells you. Open trades keep their own stops and can always be closed: only the firm's news rule can stop a close.
- **Saving** (`setChallengeSafety`) checks the numbers again (above 0, below the firm's limit) and starts the stop fresh.

## Hunt and phone alerts

Hunt compares the live chart with your saved setups. A match alerts you on
screen, or on your phone through **Web Push**: the alert is encrypted for
your phone and signed with Jaguar's private key (VAPID), which lives only on
the server.

## The referee (added 12 Dec 2026)

Trades are worked out in your browser, so in principle a person could edit
their own numbers. The referee (`features/security/trade-referee.ts`, route
`/api/verify`) re-checks an account's cloud copy on the server:

- each recent entry and exit really happened in that minute's real price range;
- each result matches its entry, exit and size;
- the balance equals the start plus every result.

Anything it can't check (very old trades whose minute prices providers no
longer keep, cross pairs, imported history) is marked "not checked", never
guessed. Traders run it from **Settings > Check my record**. Anything others
will trust later (leaderboards, certificates) must pass it first.

### Seen as it happened (added 18 Dec 2026)

The referee alone has a hole: someone could wait for a move, then type in a trade from an hour ago. Every price would be real. So the server also keeps its own record (`trade-checks.ts`, `server-trade-checks.ts`, table `trade_checks`):

1. Each minute the watcher looks at accounts that changed, and writes down trades it sees **open** for the first time, with the time on the server's own clock.
2. When a trade closes, it writes that down too.
3. Two minutes later, once that minute's prices are published, the referee judges the trade and the verdict is kept for good. With no prices after 30 minutes, the verdict is "unchecked", never a guess.

A trade is **proven** when the server saw it open and close within 3 minutes of it happening, nothing about its entry changed, its prices were real and its result adds up. Otherwise it's "late" (real prices, but not seen in time), "unchecked", or "wrong". What this can't prove: up to 3 minutes of hindsight, and a price picked inside a minute's range.

The database picks out only the numbers the check needs, so notes never leave it and the download stays small.

## Indicator alerts (added 18 Dec 2026)

`features/indicator-alerts`: the rules are one pure module (`indicator-alerts.ts`) used by the open tab (`use-indicator-alerts.ts`) and the minute watcher (`server-indicator-alerts.ts`), so both ring on the same candle. An alert rings when the line crosses on the newest closed candle: on one side at the candle before, past it now. Old news never rings (after a weekend, or a candle from before you set the alert).

With a tab open, the tab marks the alert as rung; with none open, the server does. The phone hears it once either way: the server saves "sent" before sending. The numbers can differ a little from the chart's when a long EMA has more history there.

## The automatic backtester's costs (added 18 Dec 2026)

`autotest/auto-engine.ts` uses the manual backtester's costs (`backtest-costs.ts`): candles are mid prices, so a buy enters at the ask and every exit is checked on the bid, wider around big US news and the rollover. With a part to close early, each candle is read cautiously: the stop first, then the part, then the target. If the stop moved to the entry and that same candle closed back past it, the rest counts as closed at the entry.

## The journal's trade table (added 12 Dec 2026)

`journal/trade-table.ts` holds the table's logic as data: each column says how
to read its value from a trade and its review, and sorting, filtering,
searching and the footer totals all use that. The component
(`components/journal-list.tsx`) only draws it. Your chosen columns are a
preference (`jaguar-journal-columns`). Edits in the table go through the same
`updateReview` as the trade's own page.

Saved reviews are cleaned when read (`cleanReview` in `journal-store.ts`): a
damaged answer becomes empty instead of crashing the journal.

## Parts or the full target? (added 12 Dec 2026)

`mirror/parts-vs-full.ts` takes each trade closed in parts (at least one part
`done`) and replays the price from entry, with the first stop
(`initialStopLoss`) and the first target (`initialTakeProfit`, else
`takeProfit`): whichever is reached first decides what holding everything
would have made (+planned R, or -1R; neither yet = left out). If one candle
touched both, the stop is assumed (the cautious answer), and the candle the
trade opened in is skipped because part of it came before the entry. The
trade's own fees are taken off both sides, so only the exits are compared.
A verdict (parts, holding, or about the same when the gap is within 5% of the
risk taken) appears after 10 decided trades. `parts-vs-full-client.ts` loads
the candles from entry to 3 days after the close (the finest size that fits
one request, through `toBar`) and caches settled results.

**Why R can be less than planned (17 Dec 2026).** A trade review showed "Target hit", 1 : 1.95 planned, and +1.46R, which confused the founder. All three are right: part of the trade closed earlier at a smaller profit, so the average exit was below the target. "Target hit" says how the last part ended; the R counts every part. When a trade closed in parts and its R differs from the plan, the review now says so in one plain line under the numbers (`partsRNote` in `journal/trade-story.ts`, tested with that trade).

## The price guard (added 12 Dec 2026)

Before any live price reaches the engine (where stops, targets and limits
fill), it passes `market/price-guard.ts`. It must be a number above zero and
not jump more than 20% (crypto) or 5% (forex, gold) from the last good price.
A bad one is skipped and the next good one carries on. The first price of a
market waits for a second one that agrees, unless our server's quote or the
chart's last candle gives a starting point. If a market really gaps, 3
agreeing prices in a row move the guard to the new level. Candles used to
replay missed time (in the browser and on the server) go through `toBar`, the
chart's candle check, so the three copies of the trade rules see the same
clean prices.

## Whiteboard chart and the live watchlist (added 12 Dec 2026)

**Whiteboard** is a chart type (`chart-studies.ts`): the price is still loaded,
because it sets the price scale and the times your drawings sit on, but it is
drawn as an invisible line (`use-chart-studies.ts`), so only your drawings
show. Drawings stay saved as time and price, so switching back to candles
shows them in the same places.

On the board the current price's label and line on the price scale are
switched off (`showLastPrice` in `vela-engine.ts`, Vela's `priceLabel` and
`currentPriceLine`), and every indicator is hidden: ours are skipped, and
Vela's are shown hidden on the chart only (`hiddenStudies` in
`vela-indicators.ts`). The saved indicator list is never changed, so they all
come back when you leave the board; a change you make to one while on the
board is saved with its own visibility (`keepSavedVisibility`).

**Alt+B** (`isBoardKey` in `chart-shortcuts.ts`) and the board button in the
chart's top bar go onto the board and back to the chart type you had before
(`toggleBoard` in `chart-studies.ts`, remembered under
`jaguar-chart-type-before-board`; an unknown saved type goes back to candles).

**Save to plan** (`components/board-to-plan.tsx`, shown only on the board)
lists your active strategy's steps; pick one and a picture of the board
becomes that step's picture (`setStepPicture`, then `setPlanSteps`). The
picture is made small (`shrinkCanvas` in `plan/components/shrink-image.ts`,
about 100 KB) and checked like every plan picture (`isSafePicture`: only a
JPEG, PNG or WebP data URL). If the browser has no room left, nothing changes
and it says so. With no strategy or no steps it says how to make them.

Pictures of the chart now include Jaguar's own drawings
(`components/chart-picture.ts`): Vela's screenshot has the candles and Vela's
drawings, and our drawing layer (an SVG marked `data-drawing-layer`) is
painted on top. The SVG is our own page's; if the browser refuses it, the
picture is saved without it rather than failing.

The **watchlist** (`components/watchlist.tsx`, logic in `trade/watchlist.ts`)
reads each market from the shared live price store (`useLiveTick`), the same
feed as the chart, so its prices change on every tick. It is laid out like a
trading platform's: search and a filter (all, crypto, forex, pinned only),
Instrument, Last and Chg columns, pinned markets first in the order you
pinned them, then crypto and forex. Prices are coloured by the day's change,
and forex prices show their last digit (the pipette, a tenth of a pip)
smaller. Pins are saved under `jaguar-watchlist`.

## Chart keyboard shortcuts (added 12 Dec 2026)

The same keys as TradingView, from TradingView's official list
(`trade/chart-shortcuts.ts`). That one file turns a key press into a named
command (`chartCommandForKey`, `workspaceCommandForKey`,
`layoutCommandForKey`, `watchlistStep`), and the same tables build the list
behind **Ctrl+/** (`components/shortcut-windows.tsx`), so the list can never
show a key that doesn't work. A few extras are Jaguar's own and marked
"Jaguar" there (Alt+B board, Alt+K keep drawing, Alt+J, Alt+Z, Alt+M,
Alt+Shift+P).

- **Keep drawing (Alt+K, or the pen button in the drawing toolbar):** the tool
  stays picked after each drawing, so you can mark level after level; Esc puts
  it down. Saved under `jaguar-draw-keep`; Vela's tools get it as
  `drawings.set({ keep })` and Jaguar's own tools as `keepTool` in
  `drawing-layer.tsx`. A short note says whether it's on or off.

- **Who listens:** the active chart only (`components/use-chart-keys.ts`; the
  small panes of a multi-chart layout don't), plus the Trade screen for the
  order and watchlist keys, the saved-layouts menu for "." and Ctrl+S, and the
  watchlist (when you click it) for ↓, ↑ and Space. Nothing fires while you
  type in a box or while a dialog is open.
- **Moving the chart:** ← → one candle, Ctrl+← → a quarter screen, Ctrl+↑ ↓
  zoom keeping the newest candles in view (`trade/chart-view.ts`, with limits
  so you can't zoom into nothing). With a drawing selected, the arrows move the
  drawing instead (`movedDrawing` in `drawings-store.ts`), a candle sideways or
  4 pixels up or down.
- **Typing a timeframe:** a number opens a small box; "15" Enter is 15
  minutes, "60" 1 hour, "4H", "1D", "1W", "3M" (`typedInterval`). It says why
  if the timeframe can't be used (forex has no seconds, backtests use the
  standard ones). Letters still open the market search.
- **Price scale:** Alt+L log, Alt+P percent, Alt+I inverted, or "% log inv" at
  the bottom right of the chart (`trade/price-scale.ts`, saved under
  `jaguar-price-scale`; log and percent turn each other off). Vela draws it
  (`setPriceScale`), and our drawings and order lines follow, because they turn
  prices into pixels through Vela's own frame.
- **Alt+G** puts a date's candle in the middle (`rangeForDate`); a date
  before the loaded candles says how far back they go instead of guessing.
  **Alt+S** copies a chart picture, with your drawings, to the clipboard (saved
  as a file if the browser refuses).
- **Trading keys never send an order.** Shift+B / Shift+S do what the chart's
  BUY and SELL buttons do: get a market order ready with a stop and target to
  drag. Shift+Alt+B / S get a limit order ready. You still place it, and
  every guardrail and check runs as usual.
- **Learning the keys** (`trade/shortcut-tips.ts`): the Ctrl+/ list opens with
  "New here? Start with these" (six keys), the keyboard button in the chart's
  top bar opens it, and buttons with a key show it in their tooltip. When you
  click the same button three times (Reset view, a drawing tool, a timeframe
  chip, BUY or SELL...), a calm note says once "Faster next time: Alt+R". Each
  tip shows only once; the switch at the bottom of the list turns them off.
  Counts are saved under `jaguar-shortcut-tips`, read safely like all saved
  data. The keys themselves never count, so you're only told about keys you
  don't use yet.

## Black and white candles, like a mentor's TradingView (17 Dec 2026)

The candle menu offers green & red, ash & black, and white & black (hollow rising candles, solid falling ones), plus a choice of chart background. The black and white candles used to take their colours from the app's light or dark theme, so in dark mode on a white chart they came out light grey on white. Now, when you choose a background, they take their ink from it: pure black on a light chart, like TradingView, and white on a dark one (`onBackground` in `charting/chart-palette.ts`, tested). With Jaguar's own background they still follow light and dark. Tip for the classic printed look: White & black candles on the White background.

## The order book, or DOM (added 12 Dec 2026)

For day traders: the **DOM** tab beside **Order** in the order panel, like
TradingView's. It shows the best 20 prices each side from Binance's
partial-depth stream (`<symbol>@depth20@100ms`), a whole snapshot every
100 ms, so there are no updates to stitch together and get wrong.

- `market/order-book.ts` (pure, tested) reads each message as untrusted:
  every level must be a real positive number, bids falling, asks rising, and
  the best bid below the best ask, or the whole message is skipped. It also
  builds the ladder (bars against the biggest level, a level three times the
  typical size marked as a big order) and decides the order for a clicked
  level: buying below the price you can buy at is a limit, above it a stop;
  selling is the mirror.
- `market/depth-store.ts` opens one connection per market only while the
  tab is on screen, redraws at most four times a second, reopens a dropped
  connection, and forgets the book when the tab closes, so an old book never
  shows as live.
- `trade/components/order-book-panel.tsx` draws it. Green and red are kept
  for profit and loss, so buyers are amber and sellers grey: their bars, and
  a bar at the top showing how much waits on each side (13 Dec 2026). The
  row between them is the live price (halfway between the best buyer and
  seller) with the spread. Clicking a level fills
  the form (side, limit or stop, entry, a starting stop and target) and
  switches back to the Order tab: nothing is sent until you place it.
- Crypto only. Our free forex feeds have no order book, so a forex market
  says so; Jaguar never invents one. In practice your own orders don't join
  the real queue, and the tab says that too.

## The position tool replays the trade (added 13 Dec 2026)

The long / short box on the chart (TradingView's position tool) now shows
what happened, like TradingView: `trade/position-outcome.ts` (pure, tested)
walks the candles inside the box. The trade starts on the first candle that
touches the entry price; then the stop or the target, whichever comes first
(if one candle touched both, the stop counts, because we can't see inside a
candle). `drawing-layer.tsx` draws a grey dashed line from the entry to where
the trade ended, a darker band in the result's colour while it ran, and
fades the rest of the box once the stop or target was hit. If price never
came back to the entry, there's no line and the tag says "Entry not
reached". It all updates as you drag the box. Candles past the box's right
edge don't count.

## The + beside the price (13 Dec 2026)

Move the mouse over the chart and a small + follows it beside the price
scale (`CrosshairPlus` in `chart-extras.tsx`), like TradingView. Its menu:
add an alert there, get a buy or sell order ready there, or draw a
horizontal line. Which order it offers comes from `orderForLevel`, the same
rule as the DOM: below the price, buying waits for a dip (a limit) and
selling for a break down (a stop); above it, the other way round. Picking
one fills the order panel (`readyOrderAt` in `trade-workspace.tsx`) and
**never sends anything**: you check the stop and target and press Place.
With no live price the order rows don't show, and in Analysis mode and
backtests there are none.

## Several charts at once, like TradingView (13 Dec 2026)

With 2 to 8 charts on screen (capped at 8 on 13 Dec 2026 while the layouts are polished; a saved bigger layout opens as 8), the selected chart's toolbar sits in **one bar
across the top** of the layout (`toolbarSlot` in `trade-workspace.tsx`, the
same way the drawing tools column works); the other charts show only their
legend (market, timeframe, price), so they keep their room for candles.
Click a chart to select it. Connection notes ("Catching up", "Showing saved
candles", "Slow connection") show only on the selected chart. **Same market
on every chart** (in the layout menu, on by default): pick a market on one
chart and all follow, each keeping its own timeframe; turn it off to give
each chart its own market.

## Download the candles (13 Dec 2026)

Right-click the chart > **Download candles (CSV)** saves every candle loaded
on the chart (time in UTC, open, high, low, close) for Excel or Sheets
(`trade/candles-export.ts`, tested). It goes through our CSV writer, which
guards against formula injection, and the file name keeps only letters and
digits.

## Notes: resize the list (13 Dec 2026)

Drag the edge between the notes list and the open note to make either one
wider (`notes/list-width.ts`, 200 to 520 px, remembered). Drag it narrow
enough and the list folds away so the note fills the page; the button in
the note's toolbar brings it back. Double-click the edge for the normal
width; the arrow keys work on it too.

## Background text: a second line (added 13 Dec 2026)

The text on the chart background (`chart-extras.tsx`, per market) can have
a smaller second line under it, like TradingView's "Bitcoin / U.S. Dollar"
under "BTCUSD, 4h". The **Name** button fills it with the market's full
name. Both lines are capped at 40 characters and checked when read back.

## Plan step pictures (added 12 Dec 2026)

Each step of a plan can carry a chart picture (`Plan.stepPictures`, at the same
position as its step). Every change to the steps goes through
`plan/plan-steps.ts`, so a picture always stays with its step when steps are
added or removed. Only Jaguar's own small pictures are kept (JPEG, PNG or WebP
data, never a web address or an SVG); anything else is dropped when read.
Pictures are shrunk to about 100 KB before saving, and if the browser is out
of room nothing changes and you're told.

## The review rhythm (added 12 Dec 2026)

`notes/review-rhythm.ts` knows each review's period (day, week from Monday,
month, quarter, year) and whether it's done (a note from its template was
started in that period), due (near the period's end; the daily record only on
days you traded) or later. The templates in `notes/note-templates.ts` fill in
the period's numbers from the journal. The Dashboard card
(`notes/components/review-rhythm-card.tsx`) starts the note and opens it.

## Classes (added 18 Dec 2026)

**Folders.** `features/classes` has `mentor/` (only the mentor sees it), `student/`
(only the student) and `shared/` (both use it, so both always agree). The two sides
never import each other; ESLint refuses it. Tests sit in a `tests/` folder beside what
they test. `features/classes/README.md` is the map, with how a trade travels.

**Joining.** A class lives in two places. The mentor's own save holds all of it
and works without a connection. From its first invite the database also keeps a
copy of the settings (students read them there) and the only list of students.

| File                                 | Its one job                                                     |
| ------------------------------------ | --------------------------------------------------------------- |
| `shared/server/class-server.ts`      | Every call to the database, with errors turned into plain words |
| `joining.ts`                         | Reads the answers safely and says them in a sentence (tested)   |
| `invites.ts`                         | Keeps the link and code on this device only                     |
| `use-members.ts`                     | The mentor's list of students, and sends changed settings up    |
| `use-look-again.ts`                  | Asks again every 20 to 30 seconds while the tab is in view      |
| `student/components/join-page.tsx`   | `/join/...`, the student's page, outside the platform's layout  |
| `mentor/components/members-card.tsx` | Let in, Refuse, Remove                                          |

A slow old answer never replaces a newer one, and without a connection the page
keeps who it had and never says "no students". The rules (who may join, how many
wrong codes, when a class is full) are in the database alone.

The Class page (`class-page.tsx`) decides whose side to show: a student's page for
someone who only joined classes, the mentor's for someone who has their own, and a
question for someone with neither. It waits for the list of joined classes
(`use-joined.ts`) before choosing, so the wrong page never flashes. The student's
headline comes from `student-view.ts` (tested), which counts with the same
`progressOf` as the mentor's page, so both always see the same number.

`rules-explained.ts` (tested) puts each rule in plain words for students; a test
keeps it in step with the short version, `rulesText`, so no rule can be missing.

`shared/rules/class-rules.ts` says how students are doing. A trade belongs to
an assignment if it closed between the moment it was set and the end of its last
day. A trade on another market never counts towards the number to do. Any broken
rule puts the student at the top of the list.

**The rules for trades** are in `trade-rules.ts`; every one can be off.

- Risk: what the stop it opened with would lose, in % of the balance. A trade
  with no stop has no known risk, so it doesn't break the risk limit; the stop
  loss rule catches it. Its result is shown in %, not R.
- Reward: the target compared with the stop, both as the trade opened. A trade
  with no target breaks this rule. 0.01 is forgiven, because markets round prices.
- Hours: judged by when the trade opened. Sessions are kept in their own city's
  time zone, so they follow its clock changes. Hours can pass midnight.
- Direction: buys only or sells only, when the mentor teaches one side.
- Trades in a day and loss in a day (wins count back): a trade belongs to the day
  it closed, by the class's clock.
- `countBroken`: whether a trade that broke a rule still counts.

`rules-form.ts` is the switches and boxes as typed. A rule switched off keeps its
number for later; a rule switched on with an empty box is asked about, never
treated as "no limit".

**One student up close** (`student-focus.ts`) compares the first and later half of their trades,
the average result with every rule kept and with one broken (at least five of each), and counts each mistake.

**The dashboard** (`mentor-dashboard.ts`) adds up every class, each against its
current assignment. Its days follow the mentor's own clock, because it's about
their week; whether a trade broke a rule still follows the class's clock.

**Progress over time** (`performance.ts`) takes every trade of every assignment,
past and current. Each is judged once, by the rules of the newest assignment
when it closed, so changing a rule today never rewrites the past. Averages in R
leave out trades with no stop. A student is getting better or slipping when the
later half of their trades kept the rules at least 10 percentage points more or
less often than the earlier half, with at least 10 trades to compare. More than
16 weeks are shown as months, unless the mentor picks days, weeks or months. A chart holds the newest 31
days, 26 weeks or 36 months; the running total still counts everything before them. `example-history.ts` makes the example's past
weeks from a fixed seed, so they are the same on every visit.

**The same chart for everyone** (`chart-task.ts`, `load-moment.ts`). The assignment
keeps its own copy of the candles: 120 before the moment and up to 100 after.
Free forex history for short timeframes disappears after about two months, and two
students must never see different prices. Only closed candles are used. An answer is an entry
candle, a stop, a target and a risk; the result is worked out from the candles with
the backtester's own rule (`exitOn`), never taken from the student. An
answer that couldn't have happened counts as no answer. Rules about
days, hours and counts don't apply to a past chart, and these trades stay out of
progress over time and levels. Loading stops after 20 seconds with a message.

**Strict rules** (`strict` in `trade-rules.ts`). Each rule can be one the student must
follow. A trade that breaks such a rule never counts, even when marked trades do
(`brokeStrict`). The order form refuses it first (`order-check.ts`), and this check
stays behind it, because a form in a browser can be skipped.

**Checklist** (`questions.ts`) and **levels** (`levels.ts`). An assignment keeps its own
questions, like its rules. A level counts trades with a stop, or trades that kept
every rule, in total or in a row; the trades that finish one level don't
count for the next. A level can have its own rules (goal `chosen`): every trade is
judged again by `ruleBreaks` with that level's rules, and daily limits see the whole
day, also the trades before the level began. A saved level with a damaged rule is left
out, so a lost limit can't move anyone up. No number of trades finishes a goal the mentor wrote. When the
mentor moves a student (`moves` in the class), counting starts again at that level
with the trades closed afterwards; undo takes back the newest move. Levels have
their own ids, so renaming or reordering them leaves placed students where they are.

**Dates and the library** (`task-dates.ts`, `task-library.ts`). A repeated
assignment must fit in a week, and keeps its days by the class's clock. Copying a class moves all its
assignments by the same number of days. The library is saved under `jaguar-class-library`.

**Every place has its own address** (`class-places.ts`): the dashboard, the new
class form, a class, a student in it, its settings, student progress, the library. An address that leads nowhere
shows the dashboard. Saving a form replaces its address, so Back never returns to
a form that is already saved.

**One clock for everybody** (`class-time.ts`). A class has the mentor's time
zone. Its midnight ends a trading day and the last day of an assignment, for a
student in Accra and one in Tokyo alike. Lessons are saved as days and a clock
time, not as moments, so 18:00 stays 18:00 when the clocks change.

**Each assignment carries its own rules**, which start as the class's. Changing the class
later counts from the next one, so a trade that was fine when it was made never
turns into a mistake.

**What is typed** (`class-form.ts`, `class-text.ts`). Numbers are read the way
different countries write them ("2,500", "0,5"); anything unclear is asked again,
never guessed. `read-classes.ts` reads saved classes: an older class gets plain
defaults for settings it never had, and a damaged risk limit leaves the class out
rather than lifting the limit. A rule the class never had, or trading hours that
can't be read, are off. The mentor's classes are saved under
`jaguar-classes`; a damaged save reads as empty. Classes are on the live site since
19 Dec 2026; setting `CLASSES_READY` to false hides the page, the menu line and the
Dashboard card again. Until staff verify a mentor, the database allows 5 students.

**A trade, from student to mentor.** An order made for a class carries a tag
(`forClass`): the class, the assignment, the strategy and the answers.
`trade-reporter.tsx` looks at the student's accounts half a second after anything
happens there, and every 10 seconds, and sends what the class hasn't been told
(`trade-report.ts`). Sending twice is harmless. The mentor's page asks for what
changed every 30 seconds (`use-members.ts`), so a new trade shows within about 40
seconds. This is asking again, not a live connection (WebSocket): nothing new to
protect and less that can break. Supabase Realtime could make it instant; that is a
change to the database and needs the founder's yes.

**A student's trade on the chart** (`trade-page.tsx`, `one-trade.ts`, tested). The chart is the
real one, `TradeChart`, given past candles as in a backtest (`review-chart.tsx`), so it has every tool
but can place no order. Its `drawingsFor` keeps the mentor's lines under that trade, apart from their own charts. The
candles and the replay come from `use-trade-candles.ts`, shared with the journal's small replay
(`trade-replay-chart.tsx`); both take a `ReplayTrade` (`replay-trade.ts`). `replay-timeframes.ts` (tested)
steps up to bigger candles when small ones aren't kept or can't hold the trade. The database already kept the entry, stop, target and exit; a damaged price is
left out and never guessed. Candles come from the market as for any chart, and the result right
now is worked out from the live price, so a running trade shows nothing the student could
make up later. New candles are asked for every 20 seconds and the live price moves the newest one
in between; someone replaying stays where they are. A closed trade has one exit price, so
a trade closed in parts shows the average. The example's candles (`example-replay.ts`) are built to agree
with each made-up result.

**What a mentor needs to know about a trade** (`trade-facts.ts`, tested). The table of rules reads
the same verdicts as everywhere else, so it can't disagree with them; a test checks this for every
example trade. The best and worst point come from small candles of their own
(`use-furthest.ts`), not from the timeframe on screen. The candles of the entry and the exit also hold
prices from outside the trade, so they are left out and the page says "about". The shading on the
chart shows the stop and target the trade opened with.

**Which trade of the day** (`day-order.ts`, tested) counts by when trades were opened, on the class's
clock. A filter on the progress page never renumbers them: a 3rd trade stays the 3rd even when only its
strategy is shown.

**Trades running now** (`open-now.ts`, tested). `breaksAtOpening` judges a running
trade by every rule known when it opens: risk, stop, reward, direction, hours and
market. The order form uses the same function, so the student and the mentor read the
same verdict. Rules about a whole day wait until it closes.

## Backup and restore (added 13 Dec 2026)

Settings > Backup (`features/backup`). **Download backup** writes every item
that is your data (`isDataKey`, the same items cloud save copies; not the
device's theme or the sync's own bookkeeping) into one JSON file,
`jaguar-backup-YYYY-MM-DD.json`. **Restore from a file** checks the file first
(`readBackup`): Jaguar's format and version, at most 20 MB and 2,000 items,
and only Jaguar's own item names; anything else in the file is left out. It
then says what will change and asks. The restore (`restoreBackup`) writes the
backup's items and **never deletes**: items the backup doesn't have stay. If
the browser runs out of space halfway, every item written is put back as it
was. Then cloud save sends the restored items up and the page reloads, so
every device gets them.

## First three steps (added 13 Dec 2026)

`dashboard/first-steps.ts` decides, from what you actually did, whether each
step is done: a plan exists; a trade placed here (not imported) has a stop;
a review has a real answer. The card (`first-steps-card.tsx`) uses step
numbers and words, no icons. When all three are done it saves
`jaguar-first-steps = "done"` and never shows again; Hide saves "hidden".

## Downloads: Excel, CSV, Word, PDF (added 12 Dec 2026)

Journal and Reports have a **Download** menu (`components/ui/export-menu.tsx`).
Each page builds one simple shape, a titled table (`src/lib/export/table.ts`),
and small writers of our own turn it into a file, all inside the browser:

- **Excel (.xlsx)** and **Word (.docx)** are really ZIP files of XML. Jaguar
  writes them itself (`zip.ts`, `xlsx.ts`, `docx.ts`) instead of adding a
  package; checked by opening them in Microsoft Excel and Word.
- **CSV** for any spreadsheet tool.
- **PDF** through the browser's print window ("Save as PDF").

The journal export (`journal/journal-export.ts`) has one row per trade (times,
market, prices, result in $ and R, fees, how it closed, and your review) and a
summary sheet. New exports only need to build a table.

## Tests and checks

- **Vitest** tests sit beside the code (`*.test.ts`): 840+ of them.
- **`npm run smoke`** opens the real app in a hidden browser and tries the
  ways Jaguar could fail: damaged data on every page, no chart, unknown
  drawings, no connection, dragging a stop.
- **`npm run build`** also checks the caching rules.

## How a trade opened (19 Dec 2026)

Every trade records `entryType`: market, limit or stop. It is set where trades open: `placeOrder` and `fillPendingIn` in
`paper-engine.ts` (catch-up hands its fills to the second), and `server-watch.ts` while no tab is open. `entry-text.ts`
turns it into words ("Buy limit"). Trades from before that date leave it out, and nothing guesses.

**On a class account** the mentor's rules apply. Jaguar's starting guardrails count there only if the student chose
guardrails themselves (`dailyLimits`), so nobody is locked by a limit they never set.
