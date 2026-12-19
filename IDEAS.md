# Jaguar ideas

Every product idea we've talked about, kept in one place so none gets lost.
Each one says where it stands: **Next** (build next), **Planned**, **Later**, or **Done**.
Last updated: 11 Dec 2026. **The current build list is section 11.**

---

## Who Jaguar is for, and why

**Big idea:** TradingView is where people look at charts. **Jaguar is where people get better at trading.**

- **Beginners** who don't want to lose real money while learning.
- **Traders who blew an account** and want to rebuild their discipline.
- **Prop-firm traders** who want to pass the rules before paying for a challenge.
- **Experienced traders** (5+ years, real money): see "Experienced traders" below.

**Principles (always):**

- Beginner-first: plain words, a short explanation under every feature.
- Trader freedom: advise, never force. Every rule is optional and editable.
- Dead simple to use. If a step needs explaining, cut it.

---

## 1. Hunt (Done: v1 built 2026-12-04)

**Origin:** the founder missed a short after a liquidity sweep at the top, because they were only waiting for a long.

**The idea:** Jaguar remembers your setups and tells you when the chart repeats one.

- **Name:** **Hunt**, a sidebar tab. A jaguar is a patient ambush hunter.
  - Page subtitle: _"Patient, like a jaguar. Jaguar watches the chart for setups you've won before, and tells you when it's time to pounce."_
- **It must fit every strategy:** FVG, liquidity sweeps, big candles, supply and demand, indicators, or whatever someone's mentor taught them.

### How it works: 3 moments

1. **Remember:** right-click a candle on the chart and choose **"Remember this setup"**.
   - No screenshot, no form. The name and direction are filled in automatically.
   - The same button is in the journal ("Save as a setup"), replay and backtesting.
   - **"I missed this"** marks a missed trade the same way.
2. **Wait:** Hunt watches automatically. There's nothing to switch on.
3. **Pounce:** when the chart repeats, an alert appears.

### The alert

> **There's prey out there.** BTC/USD 5m just played out your setup "Sweep of the high, short."
> Last time this made you +2.4R. _(Plain line: the chart now looks like your winning trade from 12 Nov.)_
> [ View the hunt ] [ Not now ]

- It shows in Jaguar on any page, with a sound, and as a desktop notification. Phone push comes later, with accounts.
- **View the hunt** opens Then and Now side by side: your past trade with its entry, stop and target, next to the live chart with the same levels mapped. One line says what's different now.
- **Hunt it** opens the order ticket already filled in (direction, stop, target, size from your risk setting). **You still press Place order.** Guardrails still apply.
- **Let it go** asks for a one-tap reason ("Not the same", "Against my bias", "Bad time"), which teaches Hunt.
- The buttons **"Same setup" / "Not this time"** teach it what your setups look like.

### Missed prey: tracking missed trades automatically

- Every alert you don't act on, and every pending order you cancel, becomes a **shadow trade**. Jaguar follows it with the setup's stop and target.
  - Target hit first: **Missed win** (+R).
  - Stop hit first: **Good skip** (loss avoided).
- **While you were away:** when you open Jaguar, it checks for setups that appeared since your last visit.
- **Back in history:** when you save a new setup, Jaguar finds past times it happened.
- It shows good skips too, on purpose, so the feature doesn't create FOMO.

### Fits every strategy

- **Teach by example (main way):** show it a few moments and it learns the shape. No rules needed.
- **Building blocks (optional, behind "More"):**
  - Sweep of a high or low, break of structure, change of character
  - Fair value gap formed or filled, order block touched
  - Big candle, engulfing, pin bar
  - Price enters your zone, touches or breaks your line
  - EMA cross, RSI level, MACD cross, Bollinger Band touch
  - Session open, range break
  - Combined with "and", "then" and "within N candles"
- **Starter templates by style:** Smart money, Price action, Supply and demand, Breakout, Indicators.
- **Picture cards:** beginners tap "This looks like what I trade".
- **Learn from my trades:** after about 20 trades: _"Most of your wins were pullbacks to the EMA 21 on 15m. Save this as a setup?"_
- **Linked to Strategy:** setups are stored inside a Strategy, and Hunt reads them from there. The first save creates **"My setups"** automatically. **Never** block someone or send them to make a strategy first.
- **Optional screenshot upload:** for people who have their mentor's images. Reference only.

### Hunt screen layout (professional, matches Journal and Strategy)

- **Header:** "Hunt", the subtitle, and "Watching N setups" with an On/Off switch.
- **Stats strip:** Spotted, Taken, Missed wins (+R), Good skips.
- **Tabs:** Prey now · Missed prey · My setups. Themed names under consideration: Scent, Tracks.
- **List on the left, detail on the right:**
  - Each row: market, timeframe, time, direction, setup name, an amber match % bar.
  - Detail: Then and Now charts, the last result, what's different, Hunt it / Let it go.
- **Empty state:** _"Show Jaguar your first setup"_, with three ways in.

### Hunt on the chart: the jaguar eye

- A small eye icon on the chart, quietly watching.
  - **Watching:** calm.
  - **Setup forming:** opens wider and shows a match % ("Sweep setup: 70%").
  - **Prey found:** turns amber and opens the alert.
- Hovering shows what it's watching. Clicking opens Hunt.
- If it clutters the chart, move it into the chart toolbar.

### Hunt on the Dashboard

- A card **"Your hunt this week"**: setups spotted, trades taken, missed wins, good skips, and the setup you miss most (for example "shorts after a sweep of the high").

### Hunt from a picture (the founder, 5 Dec 2026; free version built)

Send Hunt a screenshot of a setup (from YouTube, TikTok, a course, a friend) and Hunt watches for it, the same as a setup remembered on Jaguar's chart. Example: a "how to trade liquidity" video showing a sweep of the high, then a sell down to a target.

- **With AI (needs an Anthropic API key, about 1-2 cents per picture):** Claude reads the picture. It returns the kind of setup (sweep of a high or low, or a shape), the direction, the entry, stop and target if shown, and the candles as numbers. Hunt turns that into a normal setup, and the trader checks it before saving ("Is this what you meant?").
- **Without AI (free, quicker to build):** the trader uploads the picture and picks what it shows from Hunt's list (Sweep of the high → short, Sweep of the low → long, ...). Hunt uses that trigger and keeps the picture on the setup card.
- The picture is only stored in the trader's own data. It is never shared.
- **Free version: Built (5 Dec 2026).** "Add from a picture" on the Hunt page: choose, drop or paste (Ctrl+V) a screenshot, pick what it shows (sweep of a high or low, break of a high or low), buy or sell, market and timeframe, an optional name and note. Hunt matches on that event alone and shows the picture as "Then" on alerts and on the Hunt page. The AI version is still to build.

### Build order

1. Remember this setup: **Done** (right-click "Remember this setup" / "I missed this trade", and "Remember this setup" on a journal trade).
2. Matcher (the sweep event and shape similarity): **Done** (sweep within 3 candles of a 20-candle high or low; shape score 60%+ with a sweep, 82%+ shape only).
3. "There's prey out there" alert: **Done** (card, repeating alarm, desktop notification).
4. View the hunt (Then and Now): **Done**, as real zoomable charts with a candle-by-candle replay, plus "Same setup" / "Not this time".
5. Hunt it (prefilled ticket): **Done** (direction, timeframe, stop and target filled; you still press Place).
6. Missed prey (shadow trades: missed wins, good skips) and the Dashboard card: **Done**.
7. The jaguar eye on the chart: **Done** (resting, watching, "Setup forming N%", prey).
8. "How Hunt works" guide for beginners on the Hunt page: **Done**.
9. Your drawings on Hunt's charts (saved with the setup, the market's current ones on "Now"), with Hide drawings: **Done**.
10. Homepage: "Never miss your setup twice." with a real screenshot of the right-click menu, and a Hunt tab in "Explore the platform": **Done**.

**Still to decide:**

- How to define a sweep (how many candles to close back inside).
- Whether matches can come from another market or timeframe.
- Themed or plain section names.

**Free now, Pro later:** more watched markets, matching across timeframes, deeper statistics.

---

## 2. Two-sided game plan (Planned)

- Before a session, write your scenarios on the chart: _"If price sweeps the high, I short to demand. If it taps demand, I go long."_
- Jaguar watches each scenario live and tells you when one starts.
- If you only planned one direction, it asks: _"What will you do if price goes the other way first?"_ This fixes the founder's exact miss.
- Each scenario can show your past examples from Hunt.

## 3. Practice cards (Planned)

- Jaguar freezes a chart at a decision moment from **your own** history: wins, losses and missed trades.
- You pick Long, Short or Skip, then see what happened.
- Spaced repetition, like Anki: the cards you get wrong come back more often.

## 4. A check from your own record before every order (Planned)

- In the order ticket, one line from your history: _"Your shorts on BTC 5m: 7 wins out of 9. After 2 losses in a row: 1 win out of 6."_
- Advice only, never a block.

## 5. Jaguar Coach: AI (Later, after accounts)

- Not a generic chatbot. It uses an existing model (for example Claude) with the user's own data. No training needed.
- **Explain this trade** (journal), **Weekly review**, **Recall explained**, **Read the chart for beginners**.
- **Strict rule:** it explains, compares and asks. It **never** says buy or sell.
- It needs accounts and a server, a daily free limit, and more in Pro.
- Only add an "AI" badge when real AI is inside.

## 6. Prop-firm challenge practice (Later: the founder's own idea, build only when asked)

- **Goal:** confidence. _"If I pass it here, I'm likely to pass the paid one."_
- **Main selling point: the lost fee.** When you fail a paid challenge, the fee is gone (no account, no refund; firms often refund it only with the first payout after passing). Most buyers fail, often several times: 3 fails at $99 is about $300 gone. Jaguar: **fail here for free until you're ready.**
- **Homepage section, speaking to the pain** (draft):
  - Headline: _"Every failed challenge costs you the fee. Fail here for free."_
  - Pain line: _"$99 gone. Then another $99. You knew the strategy. The rules broke you: one bad day over the daily loss limit, one trade too many."_
  - Promise: _"Practise the exact rules of the challenge you're aiming for, as many times as you need. Jaguar tells you when you're ready, so the next fee you pay is the last one."_
  - Proof block: the readiness meter filling up, plus "Passed 3 in a row".
  - Honest: never promise a guaranteed pass. Promise practice and a readiness signal.
- **Accuracy is everything** (the founder will use it to pass their own Equity Edge challenge first). Copy each firm's rules down to how they are measured:
  - Daily loss: based on balance or equity? Does an open (floating) loss count? Which reset time and time zone?
  - Max drawdown: static or trailing? Trailing on balance or equity? Does it stop trailing at some level?
  - Profit target, minimum trading days (what counts as a day), time limit or none.
  - Consistency rule (no single day above X% of profit), news trading, weekend or overnight holding, max lot size, hedging, copy trading.
  - Costs like the firm's broker: spreads, commission, swaps, slippage.
  - Fail exactly when the firm would, at the same moment, and say which rule.
  - Get rules from the firm's official FAQ and terms. Show the date checked. Re-check regularly.
- **First user: the founder.** Pass the Equity Edge-style preset here first, then buy the real one. The founder plans to take Equity Edge and other prop-firm challenges in about 6 months.
- **Target:** someone who passes the practice challenge here should feel **60 to 80% confident** they'll pass the real one, because they've practised the same rules over and over. The confidence comes from repetition plus tracking their habits (which rule they break, when, after what), shown back to them. Never advertised as a guarantee.
- **Presets that copy each firm's published rules:** profit target, daily loss, max drawdown, minimum days, time limit, special rules.
  - The firm is named in plain text only (_"Matches FTMO's 2-Step rules"_), **no logos**.
  - "Not affiliated", with rules dated ("Rules as of Dec 2026").
- **A challenge dashboard like the firms' own:** profit target bar, daily loss used, drawdown room, trading days, a status ("On track", "Careful", "Failed: daily loss broken at 14:32").
- **Readiness meter:** for example "Ready for FTMO-style 2-Step: 72%". Ready = passed 3 times in a row. It shows what made you fail most.
- **A shareable certificate** when ready.
- **Homepage:** a section _"Pass the challenge here first. Then pay."_ with preset cards, a "Your own rules" card and a sample readiness meter. The "funded account" card in "Wherever you are" links to it.

### 6a. Firm rules, checked on 5 Dec 2026 (official pages only)

Percentages are of the starting balance unless said otherwise. "Static" = the floor never moves. "Trailing" = the floor rises with your best balance.

Ordered by how much each firm's official pages told us, most first.

**1. FTMO** (most detail: every rule defined with examples) (ftmo.com/en/trading-objectives)

| Challenge              | Target       | Daily loss | Max loss                                                                     | Other                                                                                  |
| ---------------------- | ------------ | ---------- | ---------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| 2-Step                 | 10%, then 5% | 5%         | 10% static                                                                   | 4 trading days per phase                                                               |
| 1-Step                 | 10%          | 3%         | 10% below the highest midnight balance (trails up at end of day, never down) | Consistency: best day ≤ 50% of total profit                                            |
| Instant (no challenge) | none         | 3%         | 10% trailing on closed balance, live                                         | Consistency 30% for payouts. **Built** (6 Dec 2026): €169–€2,999, $5K–$100K, 90% share |

- Daily loss: equity (open trades count) may not drop below _midnight balance − 5%_; resets 00:00 Prague time. Day 1 uses the starting balance.
- Target counts only with all trades closed. A trading day = a day you opened at least one trade.
- Consistency over the limit is not a fail: you just keep trading until the best day is ≤ 50%.

**2. Equity Edge** (full rules page; minimum days missing) (equityedge.io/trading-rules/trading-rules-and-guidelines)

| Challenge              | Target       | Daily loss | Max loss                                |
| ---------------------- | ------------ | ---------- | --------------------------------------- |
| 1-Step Legacy          | 10%          | 4%         | 6% trailing (highest balance or equity) |
| 1-Step Swift           | 8%           | 3%         | 5% trailing                             |
| 1-Step Flagship        | 10%          | 4%         | 6% trailing                             |
| 2-Step Legacy          | 10%, then 5% | 5%         | 10% static                              |
| 2-Step Swift           | 8%, then 5%  | 4%         | 8% static                               |
| 2-Step Flagship        | 8%, then 5%  | 4%         | 10% static                              |
| Instant (no challenge) | none         | 3%         | 5% trailing                             |

- Daily loss counts open and closed losses, from the higher of balance or equity at the start of the day. Resets 22:00 London.
- News: no opening/closing 4 min around high-impact news (Legacy/Swift); Flagship evaluation has none; Instant 8 min each side, no weekend holding. USD news = all pairs; other news = that currency's pairs and its indices.
- Banned: hedging, martingale, HFT, tick scalping, arbitrage, EAs/copiers, gap trading. "Gambling" policy: using the whole daily limit in one trade, or adding risk into news, can get profits removed.
- No time limit. Minimum trading days, from their pricing table (equityedge.io/funded): **2 days** for every challenge except 2-Step Flagship (**3 days**); Instant 7 days.
- Leverage: Legacy up to 1:40, Swift 1:30, Flagship 1-Step 1:50, Flagship 2-Step 1:100, Instant 1:30.
- Instant extras: consistency score 15%, max risk 1% per trade, 3% safety cushion, account closes after 30 days with no trading.
- Platforms: MetaTrader 5 or Match-Trader (no own trading screen). Match-Trader has a public demo at demo.match-trader.com (needs a free demo sign-up).

**Equity Edge prices, 5 Dec 2026** (fee paid once; may include a running discount)

| Size     | 1-Step Legacy | 1-Step Swift | 1-Step Flagship | 2-Step Legacy | 2-Step Swift | 2-Step Flagship | Instant |
| -------- | ------------- | ------------ | --------------- | ------------- | ------------ | --------------- | ------- |
| $2,500   | $24           | $15          | $35             | $25           | $18          | $40             | $24     |
| $5,000   | $29           | $19          | $55             | $32           | $22          | $60             | $50     |
| $10,000  | $54           | $42          | $98             | $59           | $46          | $105            | $75     |
| $25,000  | $128          | $117         | $198            | $153          | $142         | $205            | $151    |
| $50,000  | $278          | $257         | $315            | $296          | $274         | $325            | $175    |
| $100,000 | $526          | $407         | $550            | $549          | $472         | $565            | $305    |
| $200,000 | -             | -            | $1,099          | -             | -            | $1,125          | $605    |
| $300,000 | -             | -            | -               | -             | -            | -               | $899    |

- When you pass: the fee is gone (no refunds), you get a funded account of the same size, payouts every 14 days, you keep 80% of profit (90% on Instant or VIP), scaling up to $200k.

**3. Topstep (futures)** (full parameters page) (help.topstep.com, Trading Combine parameters)

| Account | Target | Max loss | Best day under | Contracts |
| ------- | ------ | -------- | -------------- | --------- |
| $50K    | $3,000 | $2,000   | $1,650         | 5 mini    |
| $100K   | $6,000 | $3,000   | $3,300         | 10 mini   |
| $150K   | $9,000 | $4,500   | $4,950         | 15 mini   |

- Max loss trails the end-of-day balance up, locks once it reaches the start balance. Touching it, even on open loss, ends the account.
- Consistency: best day under 55% of the target; going over raises the target. At least 2 trading days. Daily loss limit is optional.
- Day trading only: everything closed by 3:10 PM Chicago time.

**4. FundedNext Stellar** (summary table only) (fundednext.com/cfds)

- 2-Step: 8%, then 5%; daily 5%; max 10% static; 5 trading days; news allowed. When funded: never more than 3% at risk at once.
- Also 1-Step (10%), Lite (8% then 4%) and Instant (no target, no daily limit).

**5. The5ers High Stakes** (summary table only) (the5ers.com/high-stakes)

- 2-Step: 8% (shown as 10% on a new version), then 5%. Daily 5%, max 10% (some sizes 4% / 8%). 3 profitable days, each closing at least +0.5%. No time limit. No trades 2 min either side of high-impact news. Leverage 1:100.

**What Jaguar's engine needs to support all of these:** dollar or % limits; static, trailing-live and trailing-end-of-day floors (with "stops at start"); daily reset time and zone per firm; balance vs equity basis; phases; minimum days (any trade / profitable day ≥ X%); consistency (best day vs total profit or vs target, as "keep going" not "fail"); news windows; weekend and end-of-day close; max risk at once; contract/lot caps.

### 6b. How to make it feel real and bring people back (5 Dec 2026, not built)

**Founder's rule: it must be like the real challenge.** If the real firms don't do something, Jaguar doesn't do it inside a challenge. No practice modes, no extra warnings, no fail lines on the chart.

**Before you start: read and understand every rule**

1. **Rules briefing** before the first trade: each rule on its own card, in plain English, with a worked example using _your_ account size (like FTMO's own examples): _"$100,000 account: your daily limit is $5,000. It's set from your balance at midnight Prague time. Open trades count."_
2. **A short check** at the end (3 or 4 questions, e.g. _"You closed yesterday at $102,000. Where is today's limit?"_). Wrong answer = the card explains it again. You start only when you get them right, and tick "I've read the rules", like the real firms' terms.
3. The rules stay one click away during the challenge ("Rules" on the strip), word for word the same as the briefing.

**Exactly like the real one** 4. **Same conditions as the firm:** lots like MT5 (not units), the firm's leverage (FTMO 1:100), spread, commission per lot, swap overnight, slippage around news. 5. **Same measurements:** reset time and zone, balance vs equity, static or trailing, minimum days, consistency, news windows, weekend rules, banned strategies. Fail at the same moment the firm would. 6. **Same dashboard as the firm's:** firms show a metrics page (FTMO's Account MetriX: profit target, daily loss limit, max loss limit, trading days, each "passed / not passed / failed"). Jaguar shows the same objectives, same numbers, nothing extra. 7. **Every stage:** Phase 1 → Phase 2 (fresh account) → Funded, with payout days and payout rules. 8. **Fail message like the firm's email:** which rule, when, final numbers. The account locks (read-only). A new try is a new account, like buying again.

**Jaguar's own tools during a challenge (follow what the firms allow)**

- Real challengers use their own charts (TradingView), alerts, journals (TradeZella) and calculators next to the firm. So in Jaguar these stay on: chart and drawings, Hunt alerts (like TradingView alerts), journal and review, position size calculator, take profit in parts (FTMO and MT5 allow partial closes).
- Off, because firms ban it or don't have it: Auto-test / anything that trades for you (EAs and copy trading are banned at Equity Edge), Jaguar's rule warnings and plan locks, near-target and win nudges inside the trade screen. Your own plan rules can still be _checked after_ in the journal, like a trader's own notebook.
- Challenge trades are tagged in the journal and stats with the try ("FTMO-style 2-Step, try 4"), kept apart from Cub, Wild and Apex.

**Why people come back (outside the challenge, after the try)** 9. **Rule fit check:** run your past Jaguar trades through each firm's rules. _"Your last 60 trades would have passed FTMO 2-Step, but failed Topstep on day 4 (best day too big)."_ 10. **Readiness meter:** ready = 3 passes in a row on the same preset. Shows what stops you most. 11. **Why you fail, across tries:** _"4 of your 6 fails were the daily loss, each after 2 losses in a row."_ Shown after a try, never during it. 12. **Fees not spent:** _"6 practice tries. At $99 each, that's $594 you didn't pay to learn this."_ 13. **Today's challenge card on the dashboard:** phase, day, distance to target, room left today. 14. **Try history:** each try as a card: balance line against the fail floor, how it ended, the rule that ended it. 15. **Rules change notices:** rules are dated; when a firm changes them, tell users and offer the new preset. 16. **Ready certificate** (see 6c) plus "Check the firm's official page before you pay".

**Build order (suggested)**

- First: rules engine, FTMO 2-Step and Equity Edge presets, rules briefing and check, the firm-style dashboard strip, fail message and locked account.
- Then: journal tags, rule fit check, readiness meter, why-you-fail, fees not spent, dashboard card.
- Later: funded stage with payouts, certificate, more firms. **Built 6 Dec 2026:** funded rewards every 14 days, readiness meter, why you fail, rule fit check, ready certificate, first-visit "challenges first" (flexible). Rules change notices built 6 Dec (Challenges page). Still to build: more firms.

### 6b-2. What the real challenge screen looks like (Match-Trader, which Equity Edge uses; seen on match-trader.com, 5 Dec 2026)

Copy the layout and how it works, so challengers feel at home. Never their logo, name or colours.

- **Top bar:** account picker (each challenge is its own account: "LIVE / DEMO", name, number, balance, "+ New Trading Account"), main tabs **Trade · Prop · Copy Trading · Explore**, and Profit and Balance on the right.
- **Left:** symbol list (Fav / Top Movers / All Symbols, price, % change, spread), with a one-click card for the chosen symbol: SELL (red) and BUY (green) with the price, lot size with - / +, "Advanced Order".
- **Centre:** TradingView chart; stop and take-profit are lines you drag on the chart. Below it, tabs **Open Positions · Pending Orders · Closed Positions** with a row per trade (symbol, volume, open price, SL, TP, swap, commission, profit).
- **Stop loss / take profit box:** price with - / +, and under it the distance in points, % and $ (e.g. "-110 Points 4.34% -423.50 USD").
- **Prop tab: "Challenge Status"** (the page that matters):
  - Header: challenge name and status, Initial Balance, Current Phase, Next Phase ("Funded"), start date.
  - **Trading goals:** a progress bar of segments per goal and "Completed: 2/4". One card per goal: Profit target ($70k / $70k), Trading days (20 / 20 days), Max daily loss ($0 / $20k), Max loss ($5k / $10k), each with a tag **In progress / Passed / Failed** and a bar. "Next Stage" button when all goals pass.
  - **Balance chart** with the profit target line and the max loss line drawn across it.
  - **Daily loss limit** card: "$498.61 left", a bar, a reset countdown (08:24:02), max daily loss, the balance it's measured from, threshold.
  - **Daily summary** table: date, number of trades, result.
- **Prop tab: "All Challenges"**: cards to pick a challenge (initial balance, phases, profit split, fee), filtered by currency, balance and number of phases.
- **Small Prop widget** beside the chart (tabs Prop · Calendar · Copy Trading) with the same goal cards, so you see the rules while trading.
- **Account performance:** profit curve, win rate, profitable trades, average win and loss, monthly returns.
- Dark theme by default.

**Decision (5 Dec 2026): keep Jaguar's own layout and colours.** Looking like Match-Trader doesn't teach the rules. Familiarity comes from the rules briefing, the same numbers and the same words the firms use (Profit target, Max daily loss, Max loss, Trading days, Phase, Funded), and practising until passing feels normal. So the screens above are reference only; take ideas, not looks.

- **Trade screen in a challenge:** Jaguar's normal Trade screen plus a challenge panel: one card per goal with a bar and **In progress / Passed / Failed**, "Max daily loss: $412 left, resets in 3h 12m", phase and day. "Rules" link to the briefing.
- **Challenge status page:** the full view (goals, balance chart with the target and max loss lines, daily summary, try history), in Jaguar's style.
- **Use the firm's words and numbers exactly**; everything else is Jaguar.
- No special tour needed: the rules briefing before the first trade already explains each card, and the panel's "Rules" link reopens it.

**Staying on the right side of copyright and trademarks** (not legal advice; ask a lawyer before naming firms publicly)

- Copy _layout and how things work_ (where buttons sit, goal cards, tabs): that's generally not protected.
- Never copy their logo, icons, pictures, exact colours and look, or their text word for word. Draw everything in Jaguar's own style.
- Name firms only to describe the rules: "Matches Equity Edge's 2-Step Legacy rules (as of 5 Dec 2026)". Always "Not affiliated with or endorsed by Equity Edge, FTMO or MetaQuotes."
- Rules are facts: copy the numbers, but explain them in our own words with our own examples.

### 6b-3. Built: Equity Edge challenges (5 Dec 2026)

- **Challenges** page (sidebar, right under Trade): pick 1-Step or 2-Step, Legacy, Swift or Flagship, and the size, with the real fee shown. Then the rules, worked out for that size; then a short check (every answer right, plus a tick) before it starts.
- Each try and each phase is its own account. Failed accounts become read-only, like at the firm. Pass Phase 1 → Phase 2 → Funded.
- Trade screen: the firm's goals live (Profit target, Trading days, Daily loss, Max loss) and the 22:00 London reset clock. Leverage is fixed by the firm, hedging is blocked, and the news window is applied. Jaguar's own plan, guardrails and nudges are off.
- Status page per challenge: goals, balance against the target and max-loss lines, daily summary, rules.
- **Some people come only for challenges** (founder's friends). They don't want Cub, Wild or Apex. Done so far: the Dashboard shows the challenge instead of the level banner, and drops plan nudges, when a challenge account is active. **Next:** a first-visit choice, "I'm here for prop-firm challenges". It opens straight on Challenges and keeps Cub/Wild/Apex out of the way until they ask.
- Added 5 Dec: Equity Edge commission ($3 per round lot, half on open, half on close; indices free at the firm, Jaguar has no indices). A failing challenge was tested in the browser: trades closed as "Closed: challenge rule broken", account locked. A beginner guide ("New to prop-firm challenges?") explains prop firms, 1-Step vs 2-Step, Legacy/Swift/Flagship, and recommends 2-Step Legacy first.
- Not copied yet: real spreads (the firm's are "raw" and variable; Jaguar uses its own), the firm's exact news calendar, and the firm's full market list.
- FTMO presets: **Built (5 Dec 2026)**: 2-Step and 1-Step from ftmo.com (day at 00:00 Prague, daily limit from the midnight balance, 1-Step end-of-day trailing line and 50% Consistency, commission and leverage per market, fees in euros, news free until funded).
- Later: the certificate (founder will give design ideas).

### 6c. The ready certificate (mock-up shown in chat, 5 Dec 2026)

- Given after 3 passes in a row on one preset. Thin amber bar on top, Jaguar mark, "Challenge practice certificate", ID and date.
- Name in a serif, then: _"passed the FTMO-style 2-Step rules on a $100,000 practice account, 3 times in a row, without breaking a single rule."_
- Amber seal, white inside (white on amber): shield check, "Ready", "3 of 3 passes".
- 4 facts: tries in all, most of a daily limit used, least room above the floor, trading days.
- Small chart: balance of the 3 passes (green) above the fail line (red, dashed).
- Footer: rules date, "simulated money", "Not affiliated with or endorsed by FTMO. Not a guarantee of passing.", and a check link with the ID (needs accounts).
- Light and dark versions; download as an image to share.

## 7. Experienced traders: real money (Planned)

See the answer of 4 Dec 2026 in the chat. In short, Jaguar becomes their **all-in-one desk next to their broker**:

- **Import real trades (key feature):** MT4 and MT5 statements or CSV, cTrader export, TradingView paper export, and later automatic broker sync (for example MetaApi for MT4/5, the cTrader Open API).
  - Then journal, stats, missed prey and Hunt work on **real-money** trades.
- **Replace 4 tools with 1:** chart and alerts (TradingView), journal (TradeZella), backtesting (FX Replay and similar), position calculator. One subscription and one place.
- **Hunt alerts are useful with real money:** the alert says the setup is here. They trade it at their broker.
- **Test a new strategy or tweak** without risking capital. Use backtesting and Hunt's history scan.
- **Recovery mode** after a drawdown: strict guardrails while they rebuild.
- **Mentors:** build setups and plans and share them with students by link (needs accounts). That brings whole communities.
- **Broker connection (Later):** place real orders from Jaguar, with guardrails still on.

## 8. Homepage

- **Done:** hero _"Become the trader you know you can be."_ plus the section _"Wherever you are, you can get better."_ (3 cards).
- **Next (12:30):** turn "Wherever you are" into **4 cards, each with its own 3D art** (like the "3 steps" section), so every visitor recognises their own problem and the promise that answers it:
  1. **Just starting out:** _"I'm scared to lose real money while I learn."_ Promise: learn on live prices, mistakes cost nothing.
  2. **Blew an account:** _"I keep breaking my own rules."_ Promise: guardrails, a journal that shows why, rebuilt discipline.
  3. **Aiming for a funded account:** _"I'm afraid of failing another paid challenge."_ Promise: practise the exact rules until Jaguar says you're ready.
  4. **Experienced (5, 10, 12+ years):** _"My charts, journal and backtests are spread across 4 tools."_ Promise: one desk for journal, backtest, alerts and Hunt, next to your broker.
  - Only promise what works today. Parts still being built carry a "Coming soon" badge (for example trade import, challenges, Hunt) and lose it as each one ships.
  - 3D art ideas: a seedling or first step · a comeback or rebuild · a trophy or funded certificate · a command desk or several screens in one.
- **Later:** the challenge section (see 6), and a Hunt showcase once it's built.

## 9. Chart and platform backlog (Planned)

- **Group 1 (Done):** 20 indicators, templates, custom and seconds timeframes, saved layouts, right-click menu, alert removal on the chart, new loading screen, instant chart from saved candles.
- **Group 2:** alerts on indicators and drawings, alerts with several conditions.
- **Group 3:** watchlist and screener.
- **Group 4:** auto chart patterns, CSV export, economic calendar on the live chart.

## 9b. Habit and privacy (Done 2026-12-04)

- **Daily streak** on the Dashboard, like a language app: every day you place a trade (or a trade in a backtest) adds one; miss a whole day and it resets. Shows the last 7 days and your best run.
- **Hide my money**: an eye button by "Total balance" hides every dollar amount on the Dashboard and in the trade account bar, like a banking app.
- **Undo breakeven**: after Breakeven, the button becomes "Undo breakeven" and puts the old stop back. The confirm explains slippage (a stop can fill a few cents past its level).
- Later: a "streak freeze" (one missed day forgiven per week), streak milestones.

## 9c. Real stakes: make paper money feel real (Planned, discussed 2026-12-04)

**The problem:** traders say paper trading isn't real, because losing fake money doesn't hurt, so fear and greed never show up. **The aim:** close that gap as far as possible, so your psychology shows up in Jaguar before it costs real money. It won't be 100% the same as real money, and we say so honestly.

**The insight:** people don't only fear losing money. They fear losing things they _earned_ and _can't get back_: a streak, a rank, a record, their word. Jaguar puts those on the line.

**Ideas, best first:**

1. **Three levels, Cub, Wild and Apex** (the founder, 2026-12-04; the jaguar grows up):
   - **Money ranges (the founder, 2026-12-04, built):** Cub **$10 to $100** and Wild **$10 to $5,000**, because that's what young traders in Ghana can really afford (100 to 1,500 cedis). Small accounts (under $1,000) trade like a broker's **cent account**: forex from 10 units, gold from 0.01 ounce, so $10 can risk cents. Apex has **no range**: it starts with exactly what you grew in Wild. The old Main account keeps its $10,000. **To do:** show your own currency next to dollars (see "Your own currency" below).
   - **Cub** (beginner): practice accounts, reset any time, $10 to $100 (built).
   - **Wild** (intermediate): **Built 2026-12-04.** A Wild account starts with what you'd really deposit ($100 to $5,000). Resets still work but stay on your record. Tap the lock **3 times** (1 "No more resets." 2 "No more top-ups." 3 "You can't undo this. Ever.") and it can never be reset, deleted or switched off. Lose 90% with nothing open and it's **blown**: written on your record ("Wild: blown in 9 days ($500 down to $41)"), your streak starts again, and trading on it stops. **One Wild account at a time** (the founder): like a real broker account you grow for years, a new one opens only once the current one is blown; turning Wild mode off also goes on the record. Opened from "Wild mode" in the sidebar menu and the Trade account menu.
   - **Apex** (the "feels completely real" level): **Built 2026-12-04, money reworked the same day.** You **graduate**: after 30 days alive in Wild, and with Wild **not below where it started**, nothing open, and all 4 quiz answers right, Wild's money moves into Apex (no more, no less) and Wild closes as a win on your record ("graduated to Apex after 31 days ($50 grown to $65)"). New money comes only from an optional **monthly deposit set once** (none, $5 to $250), arriving on the same day each month, never changeable. Rules, each with its real-money "why": locked from the first second, "what is this money in your life" (losses shown as a share of it: _mental accounting_), type the dollars you could lose before every order, 2% a trade and 5% a day, 15 minutes off after a loss (_break-even effect_), stops only tighten (_disposition effect_), ~1 second fills at the price then, 3x spread around big news, a monthly statement with deposits, blown at 30% of what you put in (record, streak, climb again from a new Wild, Apex closed 30 days). Opened from Settings > Your level, the sidebar menu and the account menu.
   - **Choose your level in Settings (the founder, 2026-12-04; built):** a "Your level" section in Settings with the three (Cub, Wild, Apex) side by side; once you choose and lock, it's locked forever. Apex must push the psychology "really, really high": it should feel completely real.
   - **Homepage (suggested by Gemini, agreed; built 2026-12-04 with 3D paw, claw badge and summit):** show Cub, Wild and Apex as the path on the homepage, so visitors see where they'll grow.
2. **Your money in real life:** say once what the money means ("$500 is my rent"). Losses then show in your own terms ("This trade lost a week of transport money").
3. **Say it before you click:** big trades ask you to type or hold to confirm "I accept losing $50" before Place. That moment of hesitation is the real-money feeling.
4. **Feelings next to results:** the "How do you feel?" check-in, before and after trades, then the truth from your own record: "When you trade bored, you lose 7 times out of 10."
5. **Cool-off after a loss:** optional pause after a loss or a rule break (lock or warn, your choice), like the urge to revenge-trade in a real account.
6. **Someone is watching (after accounts):** share your record with a friend or mentor, a weekly report, a leaderboard of discipline (not profit).
7. **"What happened in this trade" (built 2026-12-04):** click the result (e.g. "Stop loss") of any closed trade for a plain walkthrough: how you got in, your plan, what you changed, how it closed (with slippage explained), the maths, and one lesson.
8. **Later, think carefully:** a small real commitment (a fee refunded when you pass, like the prop-firm idea). Needs legal care, so it isn't gambling.

**Open question (the founder, 2026-12-04):** should Cub go up to $5,000 (or start at $100) and Wild start higher? The worry: $10 to $100 in Cub feels small. The other side: Wild is "what you'd really deposit", and most young traders won't have 50,000 cedis unless a prop firm gives it. Suggested answer: let **Cub** go from $10 up to $5,000 (practise any size, no pressure), keep **Wild** at $10 to $5,000 (your real deposit), so the levels differ by **rules, not money**. Waiting on the founder.

- **Decided and built (2026-12-04):** Cub and Wild both go from **$10 to $100,000** (Cub has prop-firm sizes as quick picks). A new Wild account asks where the money would come from (savings, salary, family or a gift, a prop firm) and how long it took to save, then says it in life terms ("$25,000 is 2 years of saving"), shown on the Wild card too. Apex's "stops only get tighter" is **on by default and the trader's choice** (off = Jaguar warns on every widened stop, like a real broker allows). Apex stays like a real account: no reset, top-up or delete; only blowing it ends it, and that stays on the record.
- **Wild locked from the first second (the founder, 2026-12-04, built):** "all those easy stuff should only be done in Cub". Wild is now like a real account from the moment it opens: no reset, no top-up, no delete, no switching it off (the 3-tap lock is gone; older Wild accounts were locked from when they began). Only blowing it (on the record) or graduating to Apex ends it. Opening one asks "I understand" first.
- **Founder, later the same day:** "we shouldn't restrict them by the amount", maybe $10 up to $100,000 for both. Ideas to make a big range still feel honest:
  - **Cub, any size ($10 to $100,000):** with prop-firm sizes as quick picks ($5k, $10k, $25k, $50k, $100k), so someone practising for a challenge without doing one can still use real-looking sizes.
  - **Wild, any size, one honest question:** "Where would this money come from?" (savings, salary, a gift, a prop firm) and "How long did it take you to save it?" Jaguar then shows it in life terms: "$5,000 is 20 months of your savings." Big is allowed; it just has to feel big.
  - **Wild "funded" option:** "I'll trade a prop firm's money" unlocks big sizes but uses that firm-style rule set (daily and total loss limits), so big money comes with big rules.
  - **Size grows with you:** start Wild at what you'd deposit; each month you survive, Jaguar offers a top-up like real savings would (you choose, it goes on the record).
  - **Your own currency, not just cedis (the founder, 2026-12-04: "beyond Ghana, not everyone uses cedis"):** Jaguar picks your currency from your device (cedis, naira, shillings, rupees, reais...), changeable in Settings, and shows it next to every dollar amount ("$500 (≈ ₦780,000)"), with daily rates from a free exchange-rate service that covers African, Asian and Latin American currencies. Trading itself stays in dollars, like real brokers. Ties into Wild's "where does this money come from". **Built 2026-12-04:** guessed from the device (about 40 currencies), Settings > Your currency, shown under the Dashboard and Broker journal balance, under the order ticket's risk / reward, and in the Wild deposit sentence; rates from open.er-api.com through /api/fx, cached on our server.

**Guide (built 2026-12-04):** a /guide page in the sidebar explains everything for a complete beginner: the 3 levels, how you climb, each Apex rule with an example and its why, trading words, and "I'm confused about..." (including cent accounts). Linked from the Wild and Apex screens and Settings > Your level.

**Still to decide:** how Apex works exactly; whether new traders are offered Wild on day one or after their first week (trader freedom: always opt-in, explained well).

## 9d. Mirror: trading is a reflection of you (the founder's idea; BUILT 2026-12-04)

**Built:** /mirror (practice) and /real/mirror (broker trades). This week's one thing to work on; Patience, Discipline, Calm, Consistency (0 to 100) against last month; habits found in your own trades with their numbers, cost and one tip (revenge trades, overtrading, cutting winners, losses past the stop, moved stops, holding losers, size jumps, costly feelings, broken plans); what you do well; and a quiet "Mirror:" note on the order ticket when a new order looks like your usual losers (right after a loss, 4th trade of the day, bigger size). Next: a weekly reminder to open the mirror, and AI wording later (Jaguar Coach).
"The market is a reflection of you." A feature that shows the trader _themself_, so the mindset is built before a real account.

- **Your patterns, in your words:** from closed trades and journal feelings, Jaguar finds habits and says them plainly: "You close winners early: your average win is half your average loss." "After a loss you trade again within 5 minutes, and those trades lose 7 times out of 10." "You move your stop away in 1 trade out of 4."
- **One mirror a week:** a short weekly page: what you did well, the one habit costing you most, and one small thing to try next week. No scores to chase, just the truth.
- **Before you click:** when a new order looks like one of your bad habits (right after a loss, bigger than usual, no reason written), a quiet note: "This looks like the trades you usually lose. Still go?" Trader freedom: advise, never block.
- **Who you are becoming:** a simple "trader profile" that changes as you change (patient, rushed, revenge-prone, rule-keeper), so the beginner can watch themself grow from Cub to Apex.
- **Mindset lessons tied to your own trades:** short explanations (loss aversion, revenge trading, fear of missing out) shown only when your own record shows that habit.

## 9e. Pro features, free: pull traders from the paid tools (the founder, 2026-12-04; researched, not built)

The idea: look at what the big tools charge for and give it free in Jaguar, so even a trader with 5 or 10 years on TradeZella moves over. Prices from third-party reviews (Dec 2026), check the official pages before quoting them publicly.

**What they charge**

- **TradeZella** (journal, no free plan): Essential $35/mo, Pro $59/mo, Ultra $99/mo. Pro unlocks **Trade Replay** (replay your own trades, 1-second charts), AI insights and agents, 10 automated backtests a month, up to 50 accounts. All tiers: 300+ reports, prop-firm sync, economic calendar.
- **TraderSync**: about $30 to $80/mo; replay, backtesting and AI grading sit in the top Elite tier.
- **Edgewonk**: about $169 to $197/yr; known for **psychology tracking** (feelings, mistakes, discipline score). No auto-sync.
- **Tradervue**: free tier with a small import limit; Silver $29.95, Gold $49.95.
- **TradesViz**: free journal for stocks; Pro about $15 to $20/mo; the full **simulator, multi-chart replay and prop-firm challenge mode** are Platinum.
- **FX Replay** (backtesting): free = 2 sessions, 50 trades each, 1 indicator. Intermediate $17.99/mo, Pro $35/mo for unlimited sessions, seconds data, prop-firm simulator.
- **TradingView**: free = 2 indicators per chart, 1 chart per tab, 3 alerts, bar replay on daily bars only. Paid ($15 to $70/mo) = up to 25+ indicators, 2 to 16 charts per tab, hundreds of alerts, minute-level bar replay.

**Free in Jaguar: already have**

- Unlimited indicators on the chart, drawing tools, patterns, Gann (see the chart tools memory).
- Backtester with bar replay, unlimited sessions.
- Journal with feelings, trade review ("What happened in this trade"), Strategy playbooks, guardrails, economic calendar and news, price alerts, several paper accounts.

**Gaps to build, best first (to pull experienced traders)**

1. **Import your history: BUILT 2026-12-04** at /import (also in the account menu and the Journal). Reads MetaTrader 5 reports (UTF-16 HTML), MetaTrader 4 detailed statements, cTrader CSV, TradingView paper orders (matched first-in first-out) and balance history, and any CSV (you pick the columns). Broker suffixes map to Jaguar markets (EURUSD.r, XAUUSDm, GOLD); 1R comes from the broker's own money, so JPY pairs and indices are right; deposits and withdrawals move the balance but never count as profit; re-importing never duplicates. Trades go into a history-only account, so the Journal, Dashboard, trade reviews and score all work on them. Next: MetaTrader XLSX, NinjaTrader / Tradovate CSV, and a Reports page.
2. **Trade Replay of your own trades**: replay the chart bar by bar around any closed trade, entry to exit (TradeZella Pro).
3. **Reports: BUILT 2026-12-04** at /reports (sidebar; /performance redirects there). Your edge and your leak in a sentence, then net, win rate, profit factor, expectancy ($ and R), payoff, max drawdown, streaks, costs, green days, best/worst day, hold times; result curve; weekday x hour heatmap; by weekday, hour, market, side, hold time, exit; R distribution; your journal scored (setup grade, plan, mistakes, feelings, plan followed); month by month. Filters: period, market, side. "What are reports for?" in plain words. **Practice | Real trades** switch (the founder's idea) on the Journal and Reports, so paper trading and imported real trades never mix. Still to do: MAE/MFE from candles.

- **Automatic MetaTrader sync: WAIT FOR ACCOUNTS (the founder, 2026-12-04).** It needs a server account for MetaTrader to send trades to, so it's built right after accounts (Supabase), not before. Plan then: a small "Jaguar Sync" Expert Advisor posts each closed trade to the trader's account. Until then: import a file.
- **Trades that run with the device off: WAIT FOR ACCOUNTS (the founder, 2026-12-05).** Today practice trades live in the browser, so nothing watches them while the laptop sleeps; catch-up replays the missed candles on return, so results are right but late (no alert at the moment the stop hits, and the account only updates when you open Jaguar). Real fix, like a broker: with accounts (Supabase), open trades and pending orders are saved on the server and a small always-on worker watches prices (Binance / Kraken streams) and closes stops, targets and pending fills the moment they happen, then sends a push notification or email ("Your BTC stop was hit at 23:00, −$50"). Catch-up stays as the backup.
- **Sign in like Canva: Google One Tap (the founder, 2026-12-05).** Not a chain of pages: a small "Sign in to Jaguar with Google" card at the top right, one click and you're in and routed on. Built with Google Identity Services + Supabase signInWithIdToken. Keep a normal "Continue with Google" button (and an email link) as backup, because One Tap doesn't always show (Safari, not signed in to Google, or you closed it recently).
- **Your own profile picture and name (the founder, 2026-12-05). BUILT.** Settings → Profile: add or change a picture (cropped square, shrunk to 256 px) and the name Jaguar shows; the sidebar shows them. Logged in: saved to your account (Supabase storage "avatars"), on every device. Guest: kept in this browser.
- **Practice and imported history are separate sections (the founder, built 2026-12-04):** the imported history has its own sidebar section (folded to one line just above the account, with Overview, Journal, Reports, Import), and practice pages always show practice. Named **Broker journal** (the founder, 2026-12-04; "Real trading" sounded like depositing real money in Jaguar), with Overview, Trades, Reports and Import inside.

4. **Multi-chart layout**: 2 or 4 charts side by side (TradingView paid).
5. **Unlimited alerts that never expire** (TradingView free has 3).

- **Automatic backtesting: BUILT 2026-12-04, spread and partial closes added 18 Dec 2026** at Backtesting > Automatic (/backtest/auto). Build a strategy from plain blocks (moving-average cross, price vs MA, RSI level / turn, MACD cross, breakout, Supertrend flip, Bollinger, hours), buys / sells / both with mirrored rules; stop by ATR, % or swing; reward:risk target; exit on opposite signal or after N candles; risk % and fees per market. Four one-click presets. Runs on up to 5,000 real candles (Binance paging for crypto and gold, Kraken / Yahoo for forex), enters at the next candle's open (no hindsight), stop before target, and shows the full report with a buy-and-hold comparison. Next: compare two strategies side by side, walk-forward test.

6. **Psychology score** like Edgewonk, which fits the Mirror idea (9d).
7. **AI insights** later, with Jaguar Coach (section 5).
8. Prop-firm simulator: this is the founder's own idea (section 6), build only when asked.

**How to sell it:** a homepage line and a comparison table: "What others charge for, free in Jaguar", with their real prices next to $0.

## 9f. Learn from BabyPips (the founder, 2026-12-05; not built)

BabyPips grew on a free step-by-step course (School of Pipsology), free tools (position size, pip value, market hours) and its economic calendar. Jaguar's edge: learn AND practise in one place.

1. **Jaguar School:** short lessons that each end with a task done in Jaguar on live prices, checked automatically (place a trade with a stop; risk exactly 1%; Mirror checks revenge trades). Lessons follow Cub, Wild, Apex; finishing earns the Trading License the homepage promises. Recommended next.
2. **Free public tools, no account:** position size calculator, pip value calculator, market sessions clock, risk / reward. Pages search engines send traders to; each is a door into Jaguar.
3. **Sessions clock on the Trade screen:** which sessions are open now, tied to Reports ("You trade best in London. It opens in 40 min").
   Later: accounts and cloud (unlock MetaTrader sync, sharing with a mentor), prop-firm practice when asked, Jaguar Coach and a weekly recap, the phone version (not for now, the founder 2026-12-05).

## 9g. EdgeFlo's paid features (researched 2026-12-05; not built)

EdgeFlo (from their help centre, 2026-12-05): Basic $35/month ($385/year, 1 broker account), Plus $59/month ($649/year, up to 3 accounts, priority support, plus FloAI chat and a weekly AI report). Both include guardrails, News Block, risk calculator, journal with auto import, emotions, voice and AI reflection prompts, trade plans with stats, calendar, dashboard and EdgeScore, Sanctuary, Notebook, pre-market routine, Academy, TradeLocker / cTrader. 7-day trial with full Plus, card required. Jaguar already has, free: risk calculator, guardrails that block, pre-trading routine, plan beside the chart, alerts, partial closes, dashboard and equity curve, sessions, a score, journal with emotions and calendar, economic calendar, notes, plan builder with presets and per-plan stats, guide.
To build (best first):

1. **The Den** (their "Sanctuary"): meditation timer, ambient sounds, reset tools after a loss, intention before trading, check-in after. Pairs with Mirror.
2. **Voice journaling:** speak your trade review (browser speech-to-text, free).
3. **News trade lock:** optional, lock or warn, around high-impact news.
4. **Auto-split orders:** one order, several take-profits.
5. **Notes templates, folders, pinned notes.**
   Later: AI coach and AI weekly reports (Jaguar Coach, a paid extra), live broker connection (TradeLocker / cTrader) after accounts.

**Left to match EdgeFlo / TradeZella, free (checked 2026-12-05; accounts, prop-firm challenge and Jaguar School held by the founder):** 1. close part of a trade by hand (25% / 50%); 2. add a trade by hand (no file); 3. daily profit target guardrail (lock or warn); 4. pre-trading routine that can lock trading until ticked (optional); 5. reflection questions in reviews (no AI); 6. colour tags on notes, save a news event; 7. MAE / MFE (best and worst point while open) added up in Reports. Built since: voice journaling, news trade lock, take profit in parts, notes folders.

**Jaguar School is optional (the founder, 2026-12-05):** its own section reached from a "Jaguar School" link; experienced traders never have to go through it; beginners get a BabyPips-like path there.

**Win card (the founder, 2026-12-05; built):** when a trade closes in profit, a calm card shows what you made in your own currency (cedis etc., or dollars), how many times your risk you made, and why it worked (your plan, your target), then asks how you feel. Serious, not playful: traders want proof that Jaguar makes them better, not confetti. Can be turned off in Settings.

**Apex needs a profit target (the founder, 2026-12-05; built):** after the 30 days in Wild, you graduate only if Wild grew by a target on what it started with (5%, or 8% like prop firms). Below it, you keep trading in Wild until you reach it, and Jaguar tells you where you stand. Suggested with it: no deadline after day 30, a few trading days minimum, and a cap on how far Wild may have dropped, so the target rewards steady trading and not one big gamble. Proposed (2026-12-05, fixed after the founder spotted that a new round from a lower balance would let you graduate below what you started with): the target ($1,050 on $1,000) and the line ($900) never move, always from what Wild started with. You need 30 days in a row without going below the line, and at least the target at the end. Going below the line stops the 30-day count; it starts again from day 1 once you are back above the line. A warning when you get close to the line.

**Apex stops: flexible, not locked (the founder, 2026-12-05; built):** real brokers let you move a stop further away, so Apex should too. Planned: you may widen a stop, but Jaguar warns first with the new risk in dollars and percent ("this trade now risks $31, 3.1%: over your 2% limit"); widening past the 2% per-trade limit is still blocked; every widened stop is noted in the journal and Mirror.

**Suggested by Claude (2026-12-05); the founder approved all 10 to build (not built yet):**

1. Mistakes cost ledger: dollars lost to each tagged mistake per month.
2. "What if you'd left it alone?": what the original plan would have made on trades you touched (closed early, moved stop).
3. Your best and worst hours, from your own results, on the chart's time axis. **Built 6 Dec as a 24-hour strip on Mirror** (not yet on the chart axis).
4. Your own second opinion before an order: a quiet line from your history (advises, never blocks). **Built 6 Dec.**
5. "I'm wrong if...": one sentence before entering, checked in the review.
6. Discipline streak (trades with a stop and within risk), not a profit streak.
7. Two-week rule experiments: before vs after, with real numbers. **Built 6 Dec (Mirror).**
8. Sunday letter: one thing done well, one to fix, one rule to try, checked next week. **Built 6 Dec (Mirror).**
9. Ready for real money?: an honest readiness check from Apex survival, consistency, discipline.
10. Apex certificate: a private page with your verified record.
    Build order suggestion: 1, 2, 9 first.
    Built (2026-12-05): 1 and 2 (Mirror, "What your habits cost"), 6 (Dashboard streak card, "Rules kept"), 9 (Dashboard, "Ready for real money?"). Also built from the competitor list: best / worst point of each trade (Reports, "How far your trades went").

**Jaguar user guide PDF (the founder, 2026-12-05; not made yet):** one full beginner document covering every feature (what it does, how to use it, step by step, with screenshots), good enough to hand to a beginner who then uses Jaguar perfectly. Start from the in-app guide (src/features/guide) and keep both in step.

## 9h. The founder's ideas from a real loss (2026-12-05; BUILT)

The founder sold BTC after a liquidity sweep, moved the stop further, and lost $82.51 on a trade planned to risk about $35. Then missed a long on the bounce. From that:

- **Stop moves checked on every account (built):** moving a stop further asks first, showing the risk before and after; past your plan's risk per trade (or the 1% safe default) it is blocked and says the furthest the stop can go, or only flagged if your plan warns. Real brokers let you move stops anywhere (the risk is yours); prop firms only enforce their loss limits. Moving a stop closer, or past entry, is always allowed: it lowers risk or locks in profit (that's trailing).
- **Modify shows the cost live (built):** risk, profit at target and reward : risk when opened, now and after the change.
- **"You lost on a setup like this before" (built):** before an order, the last 30 candles are compared with the 30 before your recent losing trades (same direction); 80%+ alike shows both charts, what you lost, your noted mistakes and feeling, and lets you choose.
- **Missed a long or a short (built):** right-click a candle and say which way you missed it, so Hunt saves the right direction.
- **Wild needs 10 trading days (built):** 30 days above the line is not enough on its own; you must trade on 10 different days in the round, so one lucky trade can't graduate.

- **Win card that talks your way (built):** in Settings pick what Jaguar calls you (Bro, Sis, Boss, Champ, your name or nothing) and how it talks (Calm, Mentor, Friend, Buddy). Mentor and Buddy add a quote from top traders and mindset voices; you can add your own quotes.
- **Take profit is close (built):** a card when price is 70-95% of the way to your take profit, so you don't need to set an alert.
- **Emoji stickers and copy/paste drawings (built):** real Noto emoji on the chart; copy a drawing and paste it on another chart; keep drawing the same tool.
- **One Hunt match per moment (built):** the same candle never shows twice; only your closest setup is shown.

## 9i. What beginner traders complain about (research, 2026-12-05)

Sources: trading forums, journal-app reviews, prop-firm failure write-ups, Ghana/Nigeria finance press. Mostly anecdotes and vendor blogs, no independent survey: treat as direction, not data.

| Complaint                                                                                                      | In Jaguar?                                                                              |
| -------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Revenge trading and the daily loss limit end most prop challenges                                              | Yes: losing-streak break, daily loss lock, revenge trades in Mirror, lost-setup warning |
| Overtrading, taking setups you wouldn't normally take                                                          | Yes: trades-a-day limit, Mirror                                                         |
| Paper trading doesn't feel real, no emotions                                                                   | Partly: Wild/Apex, feelings check, local currency. Gap below                            |
| Paper fills are too perfect: limits fill on a touch, no slippage                                               | Partly: spread is charged. Gap below                                                    |
| Journals: setups too vague to compare; adding trades by hand missing                                           | Partly: plans, setup grade, Reports by plan. Add a trade by hand still queued           |
| Strategy hopping before a strategy had time to work                                                            | No. Gap below                                                                           |
| Signal groups and fake "account managers" (Telegram/WhatsApp), with Ghana and Nigeria retail forex unregulated | No. Gap below                                                                           |
| Trading high-impact news (NFP, CPI) by accident                                                                | Yes: news heads-up                                                                      |

New ideas from it (not built):

1. **Check a signal group:** paste a group's calls (or type them as they come); Jaguar paper-trades each one from the moment it was posted, and the record can't be edited or have losers deleted. In a month you know if the group is real. Fits our first users in Ghana and Nigeria.
2. **Real fills, optional:** limit orders fill only when price trades through the level, and market/stop orders get a little slippage on fast candles. A switch in Settings, so results match a real broker.
3. **Strategy hopping check:** switching your active plan after a few trades shows how many trades the old plan had and suggests 20+ before judging (fits idea 7, two-week experiments).
4. **Scam red flags lesson:** a short guide card: guaranteed returns, "send money to my account manager", broadcast-only channels, screenshots of wins only.

## 9j. Make it feel like real money: research round 2 (the founder asked, 2026-12-05; not built)

**Why Jaguar exists, in the founder's words:** Brad Goh says to treat trading like a university course and master the skill before chasing money. He has written that he opened a live account about 60 days after he started learning, over-leveraged, forced trades, failed 6 funding challenges and blew 7 accounts. Jaguar is the place to do those years of learning without paying for them in real money.

**What the research says (direction, not proof):**

- People take more risk with money they were _given_ than money they _earned_ by effort (windfall vs earned-money experiments; Stanford GSB "working hard money decreases risk tolerance"). Play money is the ultimate windfall.
- Things you built yourself feel more valuable, but only if you finish them (IKEA effect, Norton, Mochon and Ariely 2012).
- With real rewards, people become more careful straight after a loss than with pretend rewards (balloon-task brain study).
- After a loss you _closed_, people take less risk; while a loss is still _open_, they take more and chase (the realization effect).
- Money feels real when paying is tightly coupled to what you give up (cash vs card "pain of paying").
- Stakes plus a referee work best: stickK reports about 61% success with money on the line and a referee, against 14.5% with neither (the company's own numbers).
- Pilots trained under stress in a simulator did better under stress in a real aircraft (stress inoculation research).
- Losing time hurts more than losing money, because time can't be made back.

**Ideas, best first:**

1. **Earn your Wild money:** Wild's starting balance isn't typed in, it's _earned_ in Cub. Each proof of skill pays a "deposit" into your Wild savings (e.g. 10 trades with a stop and plan kept, a week inside your daily limit, a journal review streak). You built that money, so you'll guard it. Trader freedom: you can still open Wild with any amount, but it's marked "given, not earned".
2. **Losing costs time, not just money:** if Apex or Wild is blown, the money comes back only after the time it took you to save it (from the "how long did it take you to save?" answer when Wild opened). "This $500 took you 3 months to save. You can trade it again on 5 March." Cub stays open meanwhile.
3. **The trading degree (Brad Goh's university idea):** a path in semesters: Cub (learn the rules), Wild (survive), Apex (prove it), each with a minimum time and a transcript graded on discipline, not profit. A "Too early?" card when you want to rush: most people who go live in their first months blow accounts. Fits Jaguar School later (build only when asked).
4. **Pay yourself (withdrawals):** in Apex you can withdraw profit. Withdrawn money leaves the account for good, takes 1 to 3 days like a real broker, and goes into "Money you kept", which you can never trade again. The balance stops being a score and becomes money you protect.
5. **Chasing watch:** while one trade is losing and still open, opening another one, adding to it, or moving its stop away gets a warning ("You're down $40 and still open. People take bigger risks right now."). Lock or warn, your choice.
6. **Broker realism in Apex:** an account number, a monthly statement (PDF), overnight swap fees, wider spreads at rollover and news, weekend gaps, a margin-call email-style alert, and real fills (limit fills only through the price, slippage on fast candles). Every small cost a real broker takes, so nothing about Apex feels like a game.
7. **A pledge with a price you choose (stickK style):** before a week starts, pledge one rule ("no trades after a 2-loss day"). Break it and the price you picked happens: Apex locks for 24 hours, or your referee is told (after accounts), or the break is pinned to your record for a month. A small "your referee can see this" line on the order ticket.
8. **Bad-day drills (stress inoculation):** optional drills in Wild and Apex that throw a real-life problem at you during a trade: a news spike, a sudden gap, a fill worse than expected. You practise staying calm before it happens with real money. Scored on what you did, not profit.

Sources: x.com/Bradgohtrades (his own posts), theubj.com profile, Stanford GSB, Springer J. Risk Uncertainty 2023 (windfall gains), Harvard DASH (IKEA effect), PMC4935847 (real vs hypothetical rewards), ResearchGate (realization effect), APA 2008 and INSEAD (pain of paying), PMC5316505 and stickK (commitment contracts), aviation stress-training dissertation (archive.org).

## 10. Business

- Everything is **free for now**. A **Pro plan later** for the advanced parts (Hunt extras, AI coach limits, challenge extras).
- Accounts and cloud saving with **Supabase**, when the main features are done.
- **Marketing (the founder, 2026-12-05; Claude to help when the app is nearly done):** YouTube recordings of the founder learning to trade with Jaguar as a real beginner; build-in-public posts on LinkedIn (Jaguar is live, so it can be shown now).
- **Validate:** once Hunt works, give it to 10 to 20 real traders and watch whether they come back.

## 11. The big build list (the founder, 11 Dec 2026)

Everything the founder listed on 11 Dec 2026, grouped so nothing is lost. Statuses come from a quick look through the code, not from testing each feature.
**New** = not in Jaguar. **Partly** = some of it exists. **Have** = already there, check it's good enough. **Bug** = broken today.

**Order, by inversion (the founder, 11 Dec 2026):** ask what would guarantee Jaguar fails, and fix those first (see "Inversion" in CLAUDE.md).

1. **Trust (people losing work, or numbers they can't believe):** the reload bug that resets replays and notes (11a), backtesting (11a), partial profits explained in trade details and the journal (11a), our own email sender for sign-up, and login across devices (11j).
2. **Safety:** the OWASP Top 10 check with a content security policy (11j). Before anything with AI, chat or sharing.
3. **Real users:** use Jaguar every day and note every annoyance; watch 5 to 10 beginners use it with no help (11l). Their problems decide what comes next.
4. **What makes Jaguar different, discipline:** map your structure before trading, the check after a loss, review yesterday first, goals, no-trade times (11d); Mirror's disciplined-versus-actual curve (11e).
5. **Chart and backtesting depth:** 11b, 11c, 11f, on Vela.
6. **Later:** AI (11h), community and live chat (11i). Each costs money or needs moderation.

**Not building (the founder, 11 Dec 2026):** automatic Hunt trades (11e-7), the suggested trade for new visitors (11b-1) and the deep yellow sidebar (11b-11). Kept below, marked, so the decision is on record.

**Built on 11 Dec 2026 (after this list was written):** Vela is the only chart (11k); Vela kept in our own copy with a contract test, damaged saved data can't break pages, `npm run smoke` (11j); analysis mode with a Trade / Analysis switch and a first-visit choice (11b); a Zones button (supply, demand, premium and discount, fair value gap, order block, liquidity) and text straight on top of zones (11c); Hunt's eye in the chart's top bar and Add to my strategy in the right-click menu (11e); setups to avoid, with a scoreboard: where price went last time, losses dodged, losses taken anyway, how often the warning is right (11e); strategy pictures without a fixed limit, plus a bad-setups section (11g); Vela's menus in our style (11c); the morning hype on a streak (11d-11).

### 11a. Fix first

| What                                                                                                                                                        | Status                                                                                                                                                                                   | Notes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Replay on the chart jumps back to the present after about 30 seconds                                                                                        | Fixed 11 Dec 2026, confirm on the live site                                                                                                                                              | Cause: cloud save's push and pull ran at the same time; the pull took this browser's own copy from seconds before for a change from elsewhere, wrote it back and reloaded the page. They now take turns, your newer work wins over the cloud (except trading accounts), and a reload waits until you leave a text box. Test: `cloud-race.test.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Notes go back to the start page while you're typing in a sheet                                                                                              | Fixed 11 Dec 2026, confirm on the live site                                                                                                                                              | Same cause and fix as the replay bug above: the old copy overwrote what you were typing, then the page reloaded                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| Backtest: once you leave the first screen you can't see or change the time; you should reach any date, and see the charts from before your date up to today | Done 12 Dec 2026 (Go to date, Up to today, 1,000 candles before the start)                                                                                                               | The start screen has a date and a random date; the session needs them too                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| Backtesting in general has big problems: test everything and make it work well                                                                              | Checked 12 Dec 2026                                                                                                                                                                      | Every offered market on 5m and 1h, real prices, a start 20 days back: all 17 load, start on the right date and step. Found and fixed: forex backtests on short timeframes jumped to the newest days (the forex route returned the last candles instead of the first from your start, and Kraken's short history didn't hand over to Yahoo)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| Drawings made on a high timeframe (trend lines, premium and discount) become huge or messy on a low one, so you zoom in and out all the time                | Partly (12 Dec 2026: a timeframe change keeps the same time on screen; Vela's minimum candle spacing limits it)                                                                          | They should look fitted to the timeframe, with the chart still easy to scroll. 12 Dec 2026: each drawing has a quick timeframe button in the object tree (all, this one and higher, only this one), new drawings can default to it, and Vela's drawings follow it too. 11 Dec 2026: fixed points between two candles jumping to the left edge on a higher timeframe; the size on low timeframes is still open                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| A premium and discount box lying over a trend line blocks you from selecting, changing or deleting the line                                                 | Done 11 Dec 2026                                                                                                                                                                         | While the pointer is over a chart drawing, zone and premium/discount fills let the click through (`velaAt` in drawing-layer.tsx)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| Partial profits: the trade details must show each part, the amount, and what the rest won or lost at the stop. The journal must tell the whole story        | Done 11 Dec 2026                                                                                                                                                                         | A "Closed in parts" table in the trade details and the journal: each part, the rest and how it ended, adding up to the result (`trade-parts.ts`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| Double-check fills, spreads widening at big news, stop and target triggers, and partial-profit maths (breakeven moves at 1R and 2R)                         | Partly                                                                                                                                                                                   | 17 Dec 2026: full audit of fills, stops, targets, spreads and parts across all three copies. Fixed: a limit filled and stopped on the same candle now closes there (catch-up and server); the server now respects guardrail locks (loss limit, trade cap, profit lock) while the tab is closed (`fill-hold.ts`). 12 Dec 2026: checked again: the server now stops out like the app (a trade with no stop can't take the account below zero while away), and a test runs live ticks and the server through the same split trade with breakeven. 11 Dec 2026: reviewed. Fixed a real bug: take profit in parts only worked with the tab open; catch-up and the server watcher now bank parts and move the stop to breakeven too, with one shared function (`take-part.ts`) and tests that the app and the server end the same. **Built 12 Dec 2026 (the founder: "make it like the real brokers do"):** spreads widen around high-impact news (about 5× majors, 8× crosses and gold, 2× crypto, 2 minutes before to 3 after) and 3× at the 5pm New York rollover, in all three places (`news-spread.ts` through the shared `spreadFor`); a heads-up 15 minutes before and when spreads widen, saying not to open new trades; explained on the Trade screen and the News page |
| Login and cloud save must work across browsers and laptops with no lost data                                                                                | Partly (17 Dec 2026: two devices open at once can no longer silently overwrite each other; the other version is kept as a copy. Run docs/CROSS_DEVICE_TEST.md on two devices to confirm) | Built; still to be tested on the live site                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |

### 11b. Chart: room, feel and quick wins

- **Wide, open Trade page (11 Dec 2026, BUILT):** edge-to-edge chart, icon-only sidebar, shorter bars, space after the last candle, smaller text in the order panel.

1. **Not building (the founder, 11 Dec 2026).** **Suggested trade for new visitors (with stop and target):** people don't like it. Take it off, or ask first in a popup and show it only if they agree.
2. **More room:** smaller price font and a narrower price scale on the right. **BUILT 11 Dec 2026** (labels 12px to 10.5px).
3. **BUILT 11 Dec 2026.** **A jaguar at the start of the chart:** where the data begins, a jaguar icon sits at the bottom just above the time axis, like TradingView's dinosaur.
4. **BUILT 11 Dec 2026** (a "Back to where you were" button appears once you've moved far). **Back to where I was:** left and right arrows that return you to your last place on the chart when you're lost.
5. **BUILT 11 Dec 2026** (the T button in the chart's top bar). **Name on the chart background:** type any text (a pair, a coin), set its size, blur it, fade it or make it bold.
6. **BUILT 11 Dec 2026.** **Plus button beside the price on the crosshair:** add an alert or a horizontal line there.
7. **Manage layouts and drawings for each chart.** (Partly: saved layouts and the object tree)
8. **Symbol search on the chart.** (Partly: there's a market picker; in analysis mode it sits in the chart's top bar) **BUILT 11 Dec 2026** (type anywhere on the Trade page).
9. **Customise the chart:** background colour and more. (Partly: candle colours) **BUILT 11 Dec 2026** (six backgrounds; text on the chart; sessions).
10. **Trade panel with tabs:** watchlist with live prices, trading plan, alerts. (Partly: plan panel and alerts; no watchlist) **BUILT 11 Dec 2026** (Watchlist, Alerts, Plan).
11. **Not building (the founder, 11 Dec 2026).** **Deep yellow left sidebar** for contrast. Try it and judge it on screen: amber is otherwise used sparingly.
12. **Session alerts:** a reminder just before New York, London or Asia opens. **BUILT 11 Dec 2026** (bell menu; sessions also shown along the chart's bottom).

### 11c. Drawing tools and TradingView parity

Do a deep study of TradingView's drawing tools first: https://www.tradingview.com/support/solutions/43000703396-drawing-tools-available-on-tradingview/

**New or partly there**

- **Move measurer:** a ruler box you put on one high and low, then drag to another place to estimate the next move. **BUILT** (Measurers > Move measurer).
- **Distance to take profit:** drag a box to see pips, price distance and the rest. (Partly: quick measure, price range)
- **Supply and demand zones:** adjustable length and height. (11 Dec 2026: own Zones button; text and other tools now go straight on top of a zone. Length and height: check) **BUILT 11 Dec 2026:** zones are as wide as you draw them, or stretch to the right.
- **Order block tool (the founder, 18 Dec 2026; not built).** Pick the tool and click one candle. Jaguar checks it and, if it is an order block, draws the zone from that candle's high to its low, wicks included, stretched to the right. The four rules, from the teaching video the founder sent (written here for a bullish one; a bearish one is the mirror):
  1. **It closes past the candle before.** The clicked candle is the last falling one before the move up, and its close is below the low of the candle before it. A wick below isn't enough: the close decides.
  2. **It leaves a gap (imbalance).** The low of the second candle after it stays above its high. If the wicks overlap there is no gap, so it isn't an order block.
  3. **It is fresh (unmitigated).** Price hasn't come back into the zone since. Once it has, the zone is used up.
  4. **It breaks structure.** The move away from it goes past the last swing high.

  When a rule fails, a short note says which one in plain words ("Its close isn't below the candle before"), and the trader can still draw it: advise, never force. Candles that aren't finished yet can't be judged, so say "wait for the next two candles". Later: the zone fades when price comes back into it; a mentor can use the same check on a student's order block. Build it as pure, tested logic over candles (like the pattern finders), with the zone saved as time and price like every drawing. To settle before building: what counts as the "last swing high" (how many candles on each side), because mentors differ; make it a setting.
- **Text:** size, colour and style.
- **Teaching pen:** draw for a live session and wipe it all in one click. (Partly: brush, eraser, remove drawings)
- Split charts: sync crosshair, symbol and drawings. (Partly: up to 5 charts, no crosshair sync found)
- Drawing templates, such as your own Fibonacci levels. (Indicator templates exist)
- Logarithmic and inverted price scale.
- **Whiteboard: hide the candles** to draw an entry model on a blank board with a real price scale and times (from a trader's video drawn on TradingView). **BUILT 12 Dec 2026** (chart type "Whiteboard (no candles)"). Board tools **BUILT 12 Dec 2026**: the current price label and line and all indicators are hidden on the board (kept, back when you leave it); Alt+B or the board button in the top bar goes onto the board and back to the chart type you had; "Save to plan" saves the board, with your drawings, as the picture of a step in your strategy in one click. Pictures from the chart ("Save chart image", "Add to my strategy") now include Jaguar's own drawings too. Later: a grid you can snap to, and labelled boxes for "liquidity", "FVG" and so on.
- **Watchlist like EdgeFlo:** search with a filter, Instrument, Last and Chg columns, pinned markets on top, crypto and forex groups, live prices with the forex pipette smaller, underlined tabs. **BUILT 12 Dec 2026.**
- Share a chart snapshot by link. (Partly: the chart screenshot exists)
- Keyboard shortcuts: Alt+H horizontal line, Alt+T trend line, Alt+F Fibonacci, Ctrl+Z undo, Shift+click ruler. **BUILT 12 Dec 2026** (Alt+H, J, V, T, F, R, Z, M, P; Ctrl+Z/Y; Ctrl+C/V; shown in the tools menu). **All of TradingView's keys BUILT 12 Dec 2026** (from TradingView's official list): Alt+R reset (rectangle moved to Alt+Shift+R, as on TradingView), Alt+C cross line, Alt+I / L / P inverted, log and percent scale (also "% log inv" under the chart), Alt+S copy a chart picture, Alt+G go to a date, Alt+Enter fullscreen, Ctrl+Alt+H hide drawings, arrows move the chart or the selected drawing, Ctrl+arrows zoom and pan further, type a number for the timeframe ("15", "4H"), "/" indicators, "." and Ctrl+S layouts, Alt+W pin to the watchlist, ↓/↑/Space in the watchlist, Shift+B / S and Shift+Alt+B / S get an order ready (nothing sent until you place it), Ctrl+/ lists every key. Not built: Shift+click ruler, Ctrl+drag clone, Ctrl+click several drawings, Tab between charts, the depth-of-market keys (no DOM).
- **Learn the shortcuts as you go** (the founder asked how a beginner knows which keys to use, 12 Dec 2026). **BUILT 12 Dec 2026**: the Ctrl+/ list opens with "Start with these" (six keys worth learning first), a keyboard button in the chart's top bar opens it, every button that has a key shows it in its tooltip, and after you click the same button three times a short, calm note says once "Faster next time: Alt+R". Each tip shows once; Settings in the list turns them off.
- **Order book (depth of market) panel, for day traders**: a ladder of prices showing how many buy and sell orders wait at each level and where big orders sit, with click-a-level to get an order ready (TradingView's DOM keys: click for limit, Ctrl+click for stop, Shift+Alt+C to centre). **BUILT 12 Dec 2026** (the founder: "we would onboard day traders"; approved the new Binance order-book feed). Where it goes: a **DOM tab beside Order at the top of the order panel**, like TradingView's "Order | DOM" (the founder's screenshot), so it's hidden unless you pick it and never sits on the chart; the choice is remembered. Crypto first, from Binance's free order-book feed (a new live feed: needs the founder's OK, per the data-provider rule); forex shows "No order book for forex on our free feeds". Clicking a level only fills the order form (limit above or below the price, stop with Ctrl), never sends. In paper trading your own order doesn't join the real queue, so the tab says so in one line.
- Long and short position boxes linked to the order ticket. (The boxes exist; check the link)
- Session boxes or killzones (Asia, London, New York), EMA ribbon, cumulative volume delta, automatic fair value gaps, BOS and CHoCH markers.
- Renko or volume footprint. (Last: complex)

**Asked for and already there, check the quality**

- Custom and seconds timeframes, bar replay with speed control, object tree, favourites toolbar, magnet.
- Trend line, ray, horizontal line and ray, rectangle, channel, Fibonacci, price and date ranges, brush, highlighter, text, callout.
- Stochastic, SuperTrend, Ichimoku, RSI, MACD, Bollinger Bands, moving averages, anchored VWAP, volume profiles, ATR.
- Candles, hollow candles, Heikin Ashi, line and area.

### 11d. Discipline and habits

All optional, as always.

1. **Treat it like your own money:** a message when someone starts paper trading. How you trade here is a reflection of you. **BUILT 12 Dec 2026** (in the risk setup before your first trade).
2. **Map before you trade:** the app sees when you open the chart and unlocks orders after you've marked your structure. (From the founder placing a trade with no plan, just because price moved.) **BUILT 12 Dec 2026** (Strategy setting; lock orders or just warn, your choice).
3. **No-trade times:** pick days or weeks off, and hours when the charts lock. **BUILT 12 Dec 2026** (days off, locked hours, time off until a date).
4. **After a loss:** the Trade button turns lighter, and clicking it asks: revenge trading, or staying disciplined? **BUILT 11 Dec 2026** (Strategy setting, 1 to 15 minutes).
5. **Review before the next day:** on your first visit after a trading day, go through those trades first. **BUILT 12 Dec 2026** (on by default).
6. **Goals:** daily, weekly, monthly, yearly or any period ("$10,000 in 2027", "$2,500 in 3 months"), with a calm celebration at each milestone. **BUILT 12 Dec 2026** (Dashboard card, notes at each quarter).
7. **The execution gap:** many traders know what to do but don't do it. Show the gap between plan and action. (Built 12 Dec 2026: Mirror's Plan against action, and a line on the Dashboard)
8. **Comparison is the thief of joy:** teach it, and compare you only with your past self. **BUILT 12 Dec 2026** (Mirror's You against your past self: last 30 days against the 30 before, rules first).
9. **Daily plan outside trading:** prayer, study, exercise. Jaguar reminds you, and if you choose, locks the session until you're back. **BUILT 12 Dec 2026** (the routine offers Prayed, Studied today, Exercised and more in one click; lock orders until ticked).
10. **Real trading time:** the day you started and the days you truly traded ("78 days this year") on the Dashboard, so experience is proven, not claimed. (Partly: streak) **BUILT 12 Dec 2026** as Your time in Jaguar (hours in the app and on charts, days used, since when).
11. **Welcome line:** "The charts have missed you, Caleb." **BUILT 11 Dec 2026** as the morning hype: on a streak, the first visit of the day opens with a playful push ("Your greatest investment is the person you become, Caleb. Don't quit."). Can be turned off.
12. **Blown Cub accounts go on the record too.** (Partly: Wild and Apex do)
13. **From the prop-firm research:**
    - your own safety stop before the firm's limit (for example 4% of a 5% limit), lock or warn. **BUILT 18 Dec 2026** (asked as "your plan" when you start a challenge; strip tile and challenge page card; holds on the server too)
    - "this is 3x the size of the trade you just lost" in the order ticket. **BUILT 18 Dec 2026** (from 2× the last losing trade's risk, within 2 hours of it; "Back to my last size" in one click; in challenges too)
    - a comeback plan after a blown account. **BUILT 18 Dec 2026** (Dashboard card for 14 days after a blown Wild/Apex account or failed challenge: likely causes from its own trades, 10 trades at half the risk (0.25% to 1%), progress, a reminder in the order ticket; advice only)
    - a simple consistency score. **BUILT 18 Dec 2026** (Dashboard: steady size + no lucky day, 0 to 100, last 30 trades)
14. **Your best hours on the Dashboard** (the founder, 18 Dec 2026: "the time, let's say 12 o'clock, that you're able to cash out more"). **BUILT 18 Dec 2026**: the best and worst hour you open trades in ("12–1 pm · afternoon"), from Mirror's own numbers, linking to its 24-hour strip.

### 11e. Hunt and Mirror

**Hunt**

1. Separate switches: popup on or off, and watching on or off. **BUILT 12 Dec 2026** (watching at the top of Hunt; "Pop-ups and sound" in its settings: off still records every match)
2. Watch in the background on the server, with push notifications and sound. (Built 12 Dec 2026: the minute watcher runs the same scan as the tab and sends a push alert to your phone or computer with no tab open; the phone only receives alerts, you trade on the laptop. Needs the founder to apply the migration `20261212120000_hunt_push.sql` and add the VAPID keys in Vercel.)
3. Show match confidence and your record: "82% match, won 3 of last 4". (Partly)
4. Tag setups by session (London, New York, Asia) and volatility, so alerts stay quiet in dead hours. **Sessions BUILT 12 Dec 2026** (per setup, "When it works"; outside them the match is kept quietly, in the tab and on the server). Volatility not yet.
5. Archive or expire old setups that haven't triggered or performed. **BUILT 12 Dec 2026** (Archive keeps the record and stops watching; Hunt suggests it when a setup has lost more than it won over 5+ results, or brought no alert in 30 days; never automatic)
6. Work from other people's strategies too, not only your own.
7. **Not building (the founder, 11 Dec 2026): Hunt stays an alert.** **Automatic trades:** when Hunt sees something like 1:4, place it with a stop and target. Open question: where the stop goes, and whether results are accurate enough. Backtest it first, paper accounts only.

**Mirror**

1. Two lines on one chart: your real result, and your result without rule-breaking trades (revenge, widened stops, too much risk). (Built 12 Dec 2026: Mirror's You, against your own rules)
2. Leak detector in plain words: "Your win rate drops 40% within 15 minutes of a loss." (Partly)
3. Tilt score: fast re-entries and size jumps after a loss, as a daily and weekly discipline score. (Built 12 Dec 2026: Mirror's Tilt, last 7 days)
4. Study how you adjust trades (moving stops, closing early): is it fear of missing out or impatience? Feedback in Mirror and on the Dashboard. (Built 12 Dec 2026: each change named with its usual feeling)
5. Homepage section beside Hunt: "Hunt watches the market. Mirror watches you."
6. **Parts or the full target?** For trades closed in parts, what holding everything to the first target (with the first stop) would have made, added up, with a verdict after 10 decided trades. From the founder's doubt: "I make money from a partial and lose the real TP hit." **BUILT 12 Dec 2026** (Mirror card).

### 11f. Backtesting and proof that a strategy works

1. Study FX Replay for features: manual replay, custom indicators, prop-firm simulator, journal, AI coaching, economic calendar, keyboard shortcuts. https://fxreplay.com (Have: manual replay, go to any date, random date, past news on the replay, second chart, tags, Monte Carlo, Proof. **Prop-firm simulator BUILT 12 Dec 2026**: pick a firm and phase when you start a backtest; its own rules are checked on every candle and the account locks at pass or fail, with the firm's objectives shown. **Results by session BUILT 12 Dec 2026** in the scorecard. **Trading costs BUILT 12 Dec 2026**: optional (on for new backtests) spread like a real broker, wider at past Fed decisions, jobs reports and the rollover, with stops and targets checked on the bid or ask, plus the firm's commission in a challenge; close a quarter or half of a trade. Not yet: seconds data, AI coaching)
2. Count how often each setup won and lost as you test. (Partly: tags and scorecard)
3. Expectancy: what you can expect to make per trade, win or lose. (Have in the Journal and Reports; show it clearly in backtests)
4. **Rule of 100:** test a strategy over 100 trades, then judge win rate, expectancy and drawdown. **BUILT 12 Dec 2026** (Backtesting: Proof, per setup tag).
5. Proof for confidence: a clear page showing that your strategy has worked over time. **BUILT 12 Dec 2026** (each setup's running total in R, with an honest verdict).

### 11g. Plan, notes, journal and reports

1. **Plan with charts at each step:** **BUILT 12 Dec 2026** (a picture per step on the Strategy page and in the Trade plan panel). a picture and note for each level, such as internal high and range, break of structure, then confirmation of the market shift. Example: price breaks the previous higher low, then makes a lower high, so the turn to bearish is confirmed. (Partly: example pictures for the whole plan)
2. **Trade table like Notion.** **BUILT 12 Dec 2026** (choose columns, sort, filter, search, grade and note in the table). (Downloads BUILT 12 Dec 2026: Journal and Reports export to Excel, CSV, Word and PDF)
3. **Notes:** hide and show the list on the left. (Have: check it's easy to find)
4. **Notes:** more templates (partly: 5 exist), and flyers or posters people can add.
5. **Review rhythm:** record daily, review weekly, reflect monthly, refine your edge quarterly, review goals yearly, with a template for each. **BUILT 12 Dec 2026** (daily, weekly, monthly, quarterly and yearly templates filled in with your numbers; the Dashboard card shows which is due and starts it)
6. **Written reports by AI:** weekly, monthly and yearly. A paid feature at EdgeFlo, free here for now. (Each one costs money in AI use: see 11h)
7. **Backup and restore** (suggested 13 Dec 2026, against losing data). **BUILT 13 Dec 2026:** Settings > Backup downloads all your data as one file; restore checks the file, never deletes, and undoes itself if the browser is full.
8. **Your first three steps** for a new account (suggested 13 Dec 2026, for beginners with no starting point). **BUILT 13 Dec 2026:** on the Dashboard; plan, practice trade with a stop, review; ticks itself off; no icons.
9. **Position tool replays the trade** (the founder, 13 Dec 2026, like TradingView). **BUILT 13 Dec 2026:** dashed path from the entry, darker band while it ran, faded after the stop or target; a second line of background text; a clearer DOM.
10. **Share a setup** (the founder, 13 Dec 2026). For now: the camera button saves the chart as a picture to send. A share link (others open your chart and drawings) needs server storage and privacy rules, so it waits for the Safety step (OWASP check, content security policy) before anything with sharing.
11. **The + beside the price** (the founder, 13 Dec 2026, like TradingView). **BUILT 13 Dec 2026:** alert, buy or sell limit or stop (gets it ready, never sends), horizontal line.
12. **Resizable notes list** (the founder, 13 Dec 2026). **BUILT 13 Dec 2026:** drag the edge to resize; drag it narrow to hide it.
13. **From the TradingView plans comparison** (docs/TRADINGVIEW_PLANS_COMPARISON.md): indicator alerts: **BUILT 18 Dec 2026** (bell > Indicators: RSI, EMA, MACD; phone too). Range bars or Renko, auto patterns: not built. Candle data export: **BUILT 13 Dec 2026** (right-click the chart > Download candles).
14. **Homepage positioning** (the founder, 13 Dec 2026). **BUILT 13 Dec 2026:** charting, analytics and paper trading with risk management built in.
15. **Multi-chart layouts, refine later** (the founder, 13 Dec 2026). Done so far: one toolbar on top like TradingView, notes once, same market on every chart. Left: polish every layout (2 to 16) on a laptop screen, sync timeframe and crosshair options, how each layout feels in use.
16. **Charts per screen capped at 8** (the founder, 13 Dec 2026), to polish the layouts first; 9, 12 and 16 come back later.
17. **TradingView Premium pro tools, later:** volume footprint, time price opportunity, tick charts, more alerts and history.
18. **Trigger.dev for long background jobs, later** (the founder asked, 17 Dec 2026). Not needed now: the minute watcher is short and runs on Supabase pg_cron for free. Look again for AI reports, server backtests or alerts at large scale. Clerk was also considered and declined: sign-in stays on Supabase, which row-level security, cloud sync and the server watcher depend on.
19. **Mentors and their students (the founder, 17 Dec 2026).** **Status, 18 Dec 2026: the mentor's screens are built (create and change a class with language, markets, trade rules that each switch on or off, lesson times across time zones and joining rules; assignments with their own rules; a mentor dashboard over all their classes; results with an example class; student progress over time by class, student and strategy; buys-only and sells-only rules; a link plus a code to invite; one past chart the whole class answers, compared side by side; a checklist before each trade; levels by discipline; an assignment library, weeks prepared ahead, and copying a class), and students joining by link and code, with the mentor letting each one in, and the student's own Class page with a place for Messages), hidden on the live site.** **Also built 18 Dec 2026:** students see the mentor's real assignment, trade for the class on an account of its own, are refused when they break a must-follow rule, and the mentor sees open trades within about 40 seconds with the rules checked ("Happening now"). Instant news over Supabase Realtime needs the founder's yes. Next: trade review with notes, a pass mark and late trades. No payment features until the founder asks. Later, if mentors ask: MoMo payments, voice notes, live classroom. Next big feature, after the core build list is finished: trust, safety, the cross-device test, the discipline features and indicator alerts. Pricing look chosen by the founder (18 Dec 2026): `docs/design-refs/mentor-pricing-cards.jpg` (three plan cards, Monthly/Annual switch, highlighted middle plan; its prices are placeholders). **Live sessions need a live channel, not cloud save** (the founder tested it, 18 Dec 2026: a replay on one laptop didn't show on the other). Bar replay lives only in the chart's memory, and cloud save is for your own data (every 10 seconds or on a click). Mentor live mode: the mentor broadcasts market, timeframe, replay steps, drawings and trades over Supabase Realtime broadcast (a WebSocket); students in "follow" mode see it in under a second, and their own data stays theirs unless they copy a setup. Only invited students join, only the mentor drives, and everything received is untrusted data. Needs Realtime authorisation set up in Supabase: ask the founder first. **Room to create, like Figma and Canva (the founder, 18 Dec 2026):** mentors build what they want from blocks and skip the rest; nothing is forced. **BUILT 18 Dec 2026:** levels with rules of their own, levels with a goal the mentor writes and ticks off, and moving a student by hand. Not started: checklist questions with choices or yes/no as well as text. **Student groups and terms (the founder's JHS idea, 18 Dec 2026, not started):** levels show how far a student has come; groups show what help they need now, from money and discipline together, never profit alone. Keeps rules and makes money: ready to move up. Makes money but breaks rules: lucky so far. Keeps rules but loses: strategy needs work. Breaks rules and loses: needs you first. Under about 10 trades: too early to say. The mentor can rename groups, change the numbers, move anyone or switch it off. With it: school terms where Jaguar suggests move up, repeat or catch up and the mentor decides; a private repeat with a fresh balance and the history kept; a catch-up assignment from the most common mistake; a comeback tracker; the same chart exam at the start and end of a term; "your next 30 minutes" (who to see first and about what); study partners. **More class ideas (18 Dec 2026, not started):** (1) replay a student's trade and leave notes on candles; (2) mistake of the week, with three real examples and names hidden; (3) trade with me: the mentor posts a plan before the move, students say if they agree and why; (4) quiet student alert; (5) a weekly promise, checked on Friday; (6) explain it back to finish a level; (7) a letter to myself, opened at the end of the term; (8) a class fund where each trade needs two students to agree; (9) your account if you had kept every rule (close to Mirror); (10) a trading passport a student can share, built from trades Jaguar recorded. Suggested order after research (`docs/MENTOR_RESEARCH.md`): notes on a trade with replay (1), groups with the end-of-term review, the same chart exam twice, then mistake of the week (2). **Verify mentors before they can teach (the founder, 18 Dec 2026, not started):** today anyone can open the mentor side. Before classes go live, only approved mentors should create a class or an invite, and the database must refuse everyone else, not only hide the button. Students already have no link to the mentor side from their class page. To decide: what proof a mentor gives, who approves, and how long it takes. Needs a database change: ask the founder first. **Real-time messaging (the founder, 18 Dec 2026; saved for later, not started):** mentors and students write to each other inside Jaguar and see messages at once, instead of leaving for WhatsApp. Start small: a private thread between a mentor and one student, linked to a trade or assignment ("about this trade"), then messages to the whole class. Before building (inversion): only people in the same class can write; students can't message each other unless the mentor allows it; block, report and mute from day one, since some students may be young and strangers run classes; text only at first, shown as plain text, with links off or clearly marked; a limit on how fast anyone can send; messages can be deleted, and it's clear who can read them. It lives in a Messages tab on the student's page (the tab is there and says it isn't ready) and on the mentor's dashboard. Uses Supabase Realtime and new tables with their own privacy rules: ask the founder first.
    - **Add a student by hand (the founder, 18 Dec 2026; the database change is written and checked, not applied: `docs/CLASS_ADD_BY_HAND_PLAN.md`).** A fallback when the link fails, or when a mentor simply prefers it. The mentor types the student's email; a student with that confirmed email sees "Your mentor added you to London Session" inside Jaguar and presses Join. No link, no code, and no waiting, because the mentor already chose them. It also works for someone who has no account yet: the invitation waits until they sign up. Guards: the student always says yes themselves (a class shows their trades to the mentor, so nobody can be put in one silently); the mentor is never told whether an email has an account (else it becomes a way to look people up); a limit on how many can wait; the mentor can take an invitation back; it ends by itself after some days. Needs a database change of its own, so a new yes first.
    - **My progress, for students (the founder, 18 Dec 2026; being discussed, not started).** A student's whole time in their classes, even two years of it: rules kept month by month, the same student then and now, the road of levels, what they learned per lesson and assignment, their costliest habit, and their record by class, mentor, strategy and time of day. The mentor opens the same page from the student's card.
    - **More class settings for students (the founder, 18 Dec 2026).** Colour and banner picture are built. Next: reminders before a lesson and before a due date, which parts of the page show and in what order, a short name for the class, a personal goal, and what the mentor may see beyond class trades.
    - **Every number opens its trades (the founder, 18 Dec 2026; a trade now opens on its chart with replay, the figures and bars don't list their trades yet).** On the class, student and progress pages, a click on a bar, a figure, a strategy or a broken rule lists the trades behind it, and a click on a trade opens that trade itself: its chart with entry, stop and target, the replay, and what the student wrote. It needs real class trades shared between accounts first.
    - **Profile photos in classes (the founder, 18 Dec 2026; needs a database change).** Accounts already have a photo (Settings). Ask for one when joining or creating a class, and let the people of that class see it.
    - **Video explanations from the mentor (the founder, 18 Dec 2026; not started).** The mentor records or links a short video about one trade or setup and sends it to everyone in the class, to a group (a level, or students they pick), or to one student. It opens beside that trade's chart, and the mentor sees who watched it. Belongs with Messages and the Feedback Desk. Start with a link to a video they already have; recording and storing video in Jaguar costs money for each minute watched, so that comes after a decision on cost.
    - **Feedback Desk, in steps (agreed 18 Dec 2026).** (1) BUILT: any student trade on the real chart with replay, also while it runs; since 18 Dec 2026 on the full trading chart with every tool, and the student chooses for each class whether a trade shows while it runs. (2) Next, needs new tables and the founder's yes: the student asks for a review of a trade with one question; Submit for an assignment ("I'm done", what went well, what to change, the trade to check most); Sent, Seen, Reviewed; the mentor's To review list. The mentor chooses whether students may ask during a trade or only after it. (3) Notes on candles, and saved quick replies. (4) One fix to try, followed over the next five trades, and Send back for another try. Also: the student judges their own trade before the mentor's note opens; share a reviewed trade with the class, name hidden, if the student agrees; a limit of requests a week; one answer to everyone who made the same mistake.
    - **Timeframe rule (the founder, 18 Dec 2026; not started, needs the founder's yes for the database).** The mentor picks the timeframes a class or an assignment may enter on (1m, 5m, 15m, 1h, 4h, 1D, any mix), as a mark or a must, like every other rule. Today a trade doesn't record the timeframe its chart was on, so neither the rule nor "what they were looking at" is possible. It needs: the chart's timeframe saved with the order, one more column in `class_trades`, one more setting in the assignment check, and the trade page opening on the student's own timeframe. The timeframe comes from the student's browser, so it is their word, like the stop.
    - **One journal, two kinds of practice (the founder, 19 Dec 2026; not started)** and **why a mentor would never go back** (needs-attention queue, pins and voice notes, copy my setup, certificates, discipline board, phone view, academy seats): `docs/CLASS_BUSY_MENTOR_PLAN.md`.
    - **Post to the whole class, and a one-page trading plan (the founder, 19 Dec 2026; BUILT the same day, screenshots included).** **Next, asked by the founder:** a whole setup on students' live charts, and posts only for students the mentor picks; plan and the legal danger in `docs/CLASS_SETUPS_PLAN.md`. **A post that does something (idea, 19 Dec 2026):** a button in the post that draws the Asian range on the student's chart, or hides their money while a trade is open. The mentor writes once and every student in the class gets it: plain words, or a page to fill in. First template, from a post the founder shared: what I trade, when I trade, my setup in one sentence, risk for each trade, daily stop, trade management, when I don't trade. The mentor can change, add or remove lines, and send it to one class or several. The student fills it in, prints it, and can turn the lines Jaguar understands (risk, daily stop, sessions, no-trade times) into guardrails: offered, never forced. The mentor sees who filled it in and can write back. **Added the same day by the founder:** a daily motivation with a flyer that says it, and lessons such as "don't trade the wick, trade the close" that end with "reply if this happened to you": give the mentor room to do what they want. So a post has no fixed kind: title, words, flyer or picture, lines to fill in and buttons to tap, mixed freely. Ready-made posts to start from, a post for a later day, and using one again in another class. **A library, not a chat (the founder, 19 Dec 2026):** posts from nine months ago found by search, month, the mentor's topics or Saved, never by scrolling as on Telegram; later the mentor's own posts beside a broken rule, "Start here" for new students, and bringing in their old Telegram posts. Plan: `docs/CLASS_POSTS_PLAN.md`. Needs a database change (posts and answers): show it and ask first.
    - **Order types tracked (agreed by the founder, 19 Dec 2026: "we will do"; all five steps BUILT the same day).** (1) Record at opening whether a trade came from a market, limit or stop order, buy or sell; waiting orders fill in three places that change together: paper-engine, catch-up, server-watch. (2) Show "Buy limit", "Sell stop" on the trade, in the journal, on the mentor's trade screen and in Trading now. (3) Send it to the mentor: a new column in class trades, a database change shown first. (4) An optional rule, "Limit orders only", marked or must-follow. (5) A "By order type" tab in Analytics. 1 and 2 need no database change.
    - **Payment window look, for when payments come (the founder, 19 Dec 2026; not started, no payments until the founder asks).** A dark pop-up like a paid top-up screen: a title saying what is bought, one line saying how it is billed, a box naming the plan and account it goes to, four amount cards in a row (three fixed amounts with a small "save 10%" or "save 20%" tag, then "Other"), a summary block (amount, discount, estimated tax, total due in bold), a payment method row with "Add payment method", and the terms in plain words with a link. Only true discounts, said plainly, and the total before any button. Card details are never typed into Jaguar: a licensed payment company's own form.
    - **Class chat (the founder, 19 Dec 2026; planned, not started).** A room for the whole class, then mentor and student, then student to student by request only. Plan, safety rules and order: `docs/CLASS_CHAT_PLAN.md`.
    - **Feedback no one else has (19 Dec 2026; pins BUILT. **The founder loves all six and wants them built,** in this order; 2 is being built as the corrected chart).** (1) **Walk me through it:** the pins become a lesson. The chart replays candle by candle, stops at each pin, shows the words, and the student presses Next. No database change. (2) **Guess first:** at a pin the chart hides what came next and asks "buy, sell or wait?"; then it shows what happened and what the mentor would do. (3) **The trade you should have taken:** the mentor drags a better entry, stop and target; Jaguar plays both trades side by side and says what each made, in R. (4) **The same mistake again:** Jaguar links a pin to the student's other trades with the same broken rule ("third time this month"). (5) **Voice on the chart:** the mentor talks while moving and drawing; the student's chart does the same as they listen. (6) **Show me you got it:** instead of "Got it", the student places the pin where they should have entered, on the next similar chart.
    - **The busy mentor (the founder asked, 19 Dec 2026; not started).** Full plan and order: `docs/CLASS_BUSY_MENTOR_PLAN.md`. Goal: a class looked after in about 10 minutes a day. (1) **Drafts, asked for by the founder (BUILT 19 Dec 2026):** save an unfinished assignment, see it as a student will, post it only when ready. Today an assignment posts the moment it is set, and the library only takes one already posted. Drafts sit in the mentor's own save: no database change. (2) A Today page: who asks to join, rules broken, trades worth a look, what is due. (3) Trades sorted by Jaguar: kept every rule, broke one, worth a look; mark a whole group as seen. (4) Saved replies, and one message to everyone who made the same mistake. (5) Post one assignment to several classes; a whole course in order, each posted by its day. (6) Automatic reminders to those who haven't started, and steps the mentor allows: a pause after losses, the next level, the next assignment. Each is off until switched on. (7) A Sunday report of the class, ready for the lesson. (8) Set an assignment from the chart being looked at. (9) Let in everybody waiting at once. 2 to 4, 6 and 7 partly need a database change and a yes.
    - **The mentor's view of a student's chart, ready for investors (the founder asked, 18 Dec 2026; not started).** In order: (1) every marking the student made, and their timeframe, on the mentor's chart: a copy at entry, one at each change while the trade runs, and one at the close, so the replay shows each marking when it was drawn (the founder asked again, 18 Dec 2026). Only that market's drawings and only while a class trade is open; the student is told; (2) the mentor draws and writes on a candle, and the student sees it there; (3) every move of the stop or target shown on the chart; (4) several running trades side by side; (5) changes arriving in a second or two in place of up to 40 seconds (Supabase Realtime). Each needs the database, so each needs a yes. Before a pitch: a licensed price feed planned, and one measured number, the time a real mentor takes to check a trade.
    - **Own practice and class work, side by side (the founder asked, 18 Dec 2026; ideas, not started).** Today: each class has its own paper account, so balances and trades are already apart, but the journal shows one account at a time and doesn't know what a class is. Ideas: (1) one journal with a switch, Everything / My own practice / each class, and the class's colour on its trades; (2) a class trade also shows the assignment, the mentor's rules and the mentor's notes in the journal; (3) the mentor sees only class trades, the student may share one of their own ("Ask my mentor about this"); (4) My own against class: rules kept, average R and risk, next to each other, seen only by the student; (5) "Use this class's rules on my own trading", as optional guardrails; (6) the student keeps every trade and note after leaving a class. (1), (4) and (5) need no database change.
    - **Money beside R (the founder, 18 Dec 2026; not started, needs the founder's yes for the database).** "Risked $100, made $160 (+1.6R)" on every class trade, with the day's and the assignment's total. `class_trades` already stores the balance and the profit; `class_trades_read` gives the mentor only percentages, and the student's page promises that. So: the function returns both amounts, the promise changes to "your mentor sees the money of class trades, never of your own accounts", and students are told before it starts. Never worked out from the class's starting balance: it would be wrong after the first trade.
    - **Corrected version (the founder, 18 Dec 2026, asked again 19 Dec: also to many students; the database change is written and waits for a yes, `docs/CLASS_CORRECTED_CHARTS_PLAN.md`).** On the review screen the mentor presses "Make a corrected version": Jaguar copies the student's chart with their markings, entry, stop and target. The mentor moves, removes or adds markings with the normal drawing tools, moves the entry, stop and target, writes a note, and sends it. The student opens the same trade and switches between "Mine" and "Corrected" on one chart, at the same candles and zoom, so the difference jumps out; what moved is also listed in words ("stop: 45,148 to 45,020"). The student's own version is never changed, and nothing reaches the student before the mentor presses Send. It needs the student's markings first.
    - **Order to build the review screen (18 Dec 2026).** One database change for: money, the student's markings and their timeframe. Then a second one for: corrected versions, asking for a review, and the mentor's notes.
    - **Ideas from the founder's mentor mode document (saved 18 Dec 2026; none started).** Every one that limits a trader is switched on by the trader or the mentor, never forced.
      - **Shadow Mode:** students play a past session candle by candle while the mentor's own trades stay hidden. After each decision (buy, sell or stay out) Jaguar shows what the mentor did, and scores how often they decided alike, not profit. It cures "I knew it would work" after the fact. The mentor's answers must stay on the server until the student has decided.
      - **Ten quick charts:** ten past moments, about 45 seconds each, buy, sell or pass with a stop and target, marked at once against the mentor's answers. Builds on the past chart assignment, so it has the same two open points: the candles to come stay on the server, and showing stored prices to others needs the supplier's permission.
      - **If you had held (ghost curve):** when a winner is closed before its target, Jaguar follows it to its stop or target and draws a second line beside the real result. It must show both sides: the early exits that cost money and the ones that saved it. The shadow trades in Hunt already follow a trade this way.
      - **Smaller risk after losses:** after two losses in a row the risk limit halves, and it comes back after two trades that keep the rules.
      - **Today's promise:** before a session the trader writes the one setup and market they will trade and what would prove it wrong. Opening a trade outside it shows them their own words. Close to the weekly promise (5).
      - **Ranks without profit:** in a class challenge show only how well each student keeps the rules, and profit when the week ends, so nobody gambles to catch up.
      - **Something at stake:** a student may put an earned badge, such as Apex, on a monthly challenge and lose it for 7 days if they break a rule. Never money.
      - **Shared safety limit for a small team:** four students share one loss limit for the week, so they check each other's plans. Close to the class fund (8).
      - **A pause when someone is tilting:** quick orders after a loss can lock the order button for 10 minutes and tell the mentor. Mirror already measures tilt after the fact.
      - **Proof page:** a public page of a trader's or class's record. Don't call it tamper-proof yet: the server checks when a trade happened and its prices, but the stop and the balance are still the browser's word.
20. **US stocks (NVDA, AAPL, TSLA), later** (the founder signed up to Alpaca, 17 Dec 2026). Alpaca's docs: the free Trading API plan is for individual traders or a personal app; a business serving its own users uses the Broker API (paid plans, or ask their sales team). The free plan is also IEX only (about 2% of trades in their own AAPL example), 30 live symbols and 200 history calls a minute, shared by every Jaguar user. Before building: ask Alpaca (or another provider) in writing for a licence to show prices to Jaguar's users, then add it behind our own adapter with the key on the server only (`ALPACA_KEY`, `ALPACA_SECRET` in .env.local and Vercel, never `NEXT_PUBLIC_`). Stocks also need market hours, opening gaps and splits in the engine. **Finnhub** (checked 18 Dec 2026, finnhub.io/pricing and terms): every plan, free and the $3,500/month All-In-One alike, is "personal use"; the terms forbid sharing the data "or derived results" with anyone without Finnhub's written approval, and a personal plan can't be used by a business even internally. The free plan also has no candle history (the OHLC row is empty), only 60 calls a minute and live trades for 50 symbols. Useful the same way as Alpaca: ask both in writing for a price to show data to Jaguar's users, and pick the better offer.

### 11h. AI

1. **A strategy spotter:** the founder describes a strategy and gives pictures of its patterns; the AI watches and alerts when it appears. To discuss before building.
   - **Our own trained model (discussed 12 Dec 2026, on hold until the founder says go):** fine-tune a pretrained model on the founder's setups instead of only matching shapes. Plan: train on candles (exact, small, fast) and use chart pictures only to label and check; 200 to 500 examples per class from Hunt setups, missed trades, avoid setups and journal trades; split by time, never at random, with no future candles; fine-tune in Python and PyTorch on a free Colab GPU; judge it by precision and by what its alerts would have made after costs, on months it never saw; export to ONNX and run it on our server or in the browser; Hunt alerts with a confidence ("86% like your setup"), never trades. First piece to build in Jaguar: a training-data export (candles, chart picture, label, time-based split). Check each pretrained model's licence first.
2. Nothing in Jaguar calls an AI model today, so this needs a provider, a key kept on the server, and a spending limit.
3. Trades it suggests always need the trader's approval.

### 11i. Community

1. Share a trade so others can use the setup, only if you choose to.
2. Live chat during a live session, for quick feedback. Needs moderation, reporting and rate limits.
3. **Dens: mentor classes (the founder's idea, 12 Dec 2026; saved for later, not started).** A mentor opens a Den (a class) and students join it. Inside, everyone sees the same live chart in real time: the mentor's market, timeframe and markups (levels, zones, trend lines, the plan) are broadcast to students as they draw, and it works the other way too, so a student can share their chart and markup for the mentor to review. Built on a real-time connection (WebSocket).
   - _Why it fits:_ beginners learn fastest by watching someone mark structure live; it joins the teaching pen (11c), live chat (above) and shared setups (1).
   - _What already helps:_ drawings are saved as time and price, never pixels, so a markup can be sent as small data and drawn the same on any screen size; every chart is Vela behind our own types.
   - _Things to decide first:_ who can open a Den (anyone, or approved mentors), free or paid (if paid, money goes through a proper payment provider and the wording says what Jaguar is), how many students per Den, and recordings or not.
   - _Before building (inversion):_ Vercel can't hold WebSocket connections itself, so use a real-time service (Supabase Realtime is already in our stack, or a dedicated one); only the mentor can draw on the class chart unless they hand over the pen; every message is checked like outside data (size, type, rate limits), drawings go through the same checks as saved ones; moderation and reporting for chat; a student's own account, trades and notes are never shared without their choice. Comes after the security step (OWASP and CSP, done) and the price guard (11j audit).

### 11j. Security and data

- **An account is needed for the platform (the founder, 11 Dec 2026). BUILT.** Visitors sign up first; guest practice on the device moves into the account. Before inviting people: check that sign-up emails reach addresses outside the project, because Supabase's built-in email is limited and meant for testing (it needs our own email sender).

1. **OWASP Top 10:** check the app against all ten and fix what's missing. No content security policy was found in the code. **First pass DONE 12 Dec 2026**: CSP and headers, rate limits, safer picture route, sandboxed note print, Vitest 4. Register and what needs the founder: `docs/SECURITY.md` (database caps and bucket listing proposed, Supabase password length and email confirmation, and the server as referee before leaderboards or payments).
2. **Vela and prompt injection audit (no code changes until the founder approves):** **BUILT 12 Dec 2026** (approved by the founder): price guard on every live price and replay candle, safe message reading, Vela code-surface test. `docs/VELA_AND_INJECTION_AUDIT.md`.
   - _Present first:_ how data flows today, the weak points, the proposed changes, and a test plan.
   - _Check:_ the skill's full instructions, the Snyk W011 warning, how Binance, Coinbase and Hyperliquid data is fetched, how `listSymbols()`, candles and exchange metadata would flow into Jaguar, and whether outside data reaches an AI, a tool or code that runs.
   - _Protect:_ treat exchange data as untrusted; validate each provider's replies and symbols; handle odd Unicode, control characters, long or broken values; show names as plain text; keep data apart from AI instructions; keep keys away from AI actions; check permissions on the server; allow AI only named actions; need approval for trades.
   - _Test:_ malicious symbol names, injected instructions in metadata, Unicode and control characters, broken data, AI calls that aren't allowed, attempts to read secrets, and real HIP-3 symbols, which must still work.
   - _Limits:_ don't block all HIP-3 symbols, don't break the charts, don't replace the market-data design.
   - _First look (11 Dec 2026, not the audit):_ the installed skill is one page of instructions with no scripts. Jaguar doesn't include Vela, Coinbase or Hyperliquid, has a fixed list of markets, and calls no AI model, so this path doesn't exist in Jaguar today. The plan in 11k feeds Vela from our own data, not its bundled providers, which avoids `listSymbols()` from Hyperliquid.
     **Gold taken off for now (the founder, 12 Dec 2026):** its price was Binance's PAXG token, about $20 below real spot gold. It's hidden from every list and from new trades (`offered: false` in symbols.ts); old gold trades still show. Bring it back with a real XAU/USD feed: Swissquote's public spot quotes (free, live only, unofficial) with PAXG history shifted to match, or a licensed feed with real gold history.
3. **Free price data is a known risk (noted 12 Dec 2026, must be fixed before Jaguar takes payments).** NZD/USD, USD/JPY and USD/CHF come from Yahoo's unofficial feed every few seconds, and weekly and monthly charts too. Cross pairs (GBP/JPY, EUR/JPY, EUR/GBP, built 12 Dec 2026) make it worse: the dollar value of every profit, loss, margin and fee would depend on TWO unofficial Yahoo prices (the pair and a helper rate like USD/JPY). Yahoo can change, slow down or stop without notice, and its terms don't cover commercial use. Fine for free practice; before charging money, move every forex price to a licensed feed (Pyth Pro, Polygon, Twelve Data, or a broker's), and never let a missing helper rate be guessed: block the order instead (built that way: orders, stop changes, closes and swaps wait for the rate; replays use the rate of the same minute).
4. **A Jaguar market-data service** that manages providers, history, live prices and consistency. (Partly: shared live store, fallbacks and our own forex routes, but crypto goes straight from the browser to Binance and there's no central service)
5. **Explain to the founder** how chart data is fetched, processed and shown.

### 11k. Move the charts to Vela (decided by the founder, 11 Dec 2026; DONE: Vela is the only chart, the old one is removed; results in `docs/charting/VELA_PHASE6_RESULTS.md`)

- **Vela replaces TradingView Lightweight Charts** as the engine that draws our charts. Full brief: `docs/charting/VELA_MIGRATION_BRIEF.md`. Assessment and security audit: `docs/charting/VELA_ASSESSMENT.md`. Test page results: `docs/charting/VELA_PHASE2_RESULTS.md`.
- **Phase 4 (11 Dec 2026, BUILT, Vela chart only):** all 105 of Vela's indicators and its drawing tools, inside our own icons and menus. Results: `docs/charting/VELA_PHASE4_RESULTS.md`.
- Jaguar keeps its own look, layout and market data. Vela draws the chart; it doesn't take over the app.
- **Phases:** 1. assessment and security audit, 2. a separate test page, 3. the main chart, 4. indicators, drawings and trade lines, 5. several charts, 6. remove the old one, only once the new one is proven.
- **Licences (npm, 11 Dec 2026):** the chart and its UI kit are Apache-2.0, which allows commercial use and has notice rules to check. Vela is below version 1.0, so updates may break things: pin the version.
- **Pine Script panel:** Pine Script is TradingView's language for writing your own indicators and strategies. Vela's engine for it (`@luxalgo/vela-pinets` and `pinets`) is AGPL-3.0, which can require publishing Jaguar's own source code. Don't install it until the founder decides.
- **Study Vela too:** what it does well, and the problem we solve that it doesn't: making you a better trader, not only giving you a chart.

### 11l. Content, homepage and launch

1. **Docs site** for newcomers, like Vercel's and Supabase's.
2. **FundedNext** as the next challenge firm: research its official rules, and use its colours like the other firms.
3. **News page:** add Anthropic and more companies. Anthropic needs checking first: show a live price only if its shares trade publicly, otherwise headlines only.
4. Check the dates and wording on the homepage.
5. Own domain (check that the name is free to use) and a "Built by" line.
6. Trade on Jaguar every day and write down every annoyance, extra click and confusing number.
7. Watch 5 to 10 beginners use Jaguar with no instructions.
8. The bar: good enough that professionals come here to do their analysis. (11 Dec 2026: the homepage now speaks to them too: a fourth "For you" card and a line in the hero pitch point to Analysis mode.)
9. **A jaguar video in the hero (the founder, 11 Dec 2026):** a real video playing behind the headline, a jaguar walking out of a forest, like motion graphics. To decide: where the footage comes from (licensed stock or made for us, never taken without rights), keeping the page fast (a short, compressed loop, a still image first, no video on slow connections or with "reduce motion"), and dark enough behind the text to stay readable. The 3D objects and the diamond are gone, so this would be the hero's one moving picture.
