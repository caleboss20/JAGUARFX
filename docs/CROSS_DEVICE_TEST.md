# Cross-device save: the hands-on test

Cloud save copies your Jaguar data to your account, so another browser or laptop shows the same trades, notes and drawings. The code has tests (`features/cloud/*.test.ts`), but only a real test on two devices proves it. Run this before inviting testers, and again after any change to `cloud-sync.ts`.

You need two places to sign in: device **A** (your laptop) and device **B** (another laptop, or another browser such as Edge and Chrome on the same one). Sign in with the same account on both. Only you type your password.

## 1. One device at a time (the normal case)

1. On **A**: place a practice trade with a stop and a target, write a note, draw a trend line on BTC/USD, and fill in the review of a closed trade in the Journal.
2. Wait 10 seconds (changes go up every few seconds).
3. On **B**: open Jaguar, or refresh it.
   - The trade, note, line and review are all there. ✅ / ❌
4. On **B**: move the trade's stop and edit the note. Wait 10 seconds.
5. On **A**: switch back to the tab.
   - The page refreshes once and shows B's stop and note. ✅ / ❌

## 2. The tab is closed (the server's watcher)

1. On **A**: place a trade with a stop close to the price, then close every Jaguar tab on every device.
2. Wait until price would have reached the stop (a few minutes on a 1-minute chart).
3. Open Jaguar on **B**.
   - The trade is closed in the Journal, at the stop, with the time it happened. ✅ / ❌

## 3. Both devices open at once (the risky case, fixed 17 Dec 2026)

1. Open Jaguar on **A** and **B** at the same time, both on Notes.
2. On **A**: add a line to a note. Wait 10 seconds.
3. On **B**, without switching tabs: add a different line to the same note. Wait 10 seconds.
4. Refresh both.
   - Both show the same note (one device's version wins). ✅ / ❌
   - The other version isn't lost: Settings > Backup > download, then search the file for `jaguar-sync-conflict:`; it holds the version that lost, with the time. ✅ / ❌

For a trading account, the version in the cloud always wins (the server may have closed a trade); the other one is kept the same way.

## 3b. Both open on the Trade screen (fixed 18 Dec 2026)

1. Open Jaguar on **A** and **B**, both on Trade, with the same trade open, and leave both in view.
2. On **A**: move the trade's take profit (or stop).
3. Watch **B** without touching it.
   - Within about 15 seconds, B shows the new take profit, without the page reloading. ✅ / ❌
   - Or click anywhere on B: it checks at once and shows it within a second or two. ✅ / ❌
4. On **B**: close the trade.
   - Within about 15 seconds, it's gone from A's open positions and in A's closed ones. ✅ / ❌

Before this fix, B only looked for changes when opened or when you switched back to its tab, so step 3 showed nothing.

## 4. Signing out and in

1. On **B**: sign out, then sign in with a second test account.
   - None of the first account's trades or notes show. ✅ / ❌
2. Sign out and back in with the first account.
   - Everything is back. ✅ / ❌

Write anything that fails in `docs/CHALLENGES_LOG.md` (what you did, what you saw), and bring it to the next session.
