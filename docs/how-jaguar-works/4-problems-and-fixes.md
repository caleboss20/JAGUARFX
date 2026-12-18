# Part 4. Problems and fixes

Every real problem met while building Jaguar (what went wrong, why, the fix,
and what stops it coming back) is recorded in **`docs/CHALLENGES_LOG.md`**.
It is kept in one place on purpose, so nothing is written twice and goes out
of date. Security findings have their own register, `docs/SECURITY.md`.

## How we handle a problem

1. **Ask what would guarantee failure** before shipping (inversion): a trader
   losing data, a blank page, wrong maths, a supplier vanishing, no
   connection, confused beginners. Then make each impossible.
2. **Find the cause, not the symptom.** Reproduce, measure, then change code.
   Some "bugs" turned out to be the network, not our code.
3. **Fix it once, in the shared place,** so all three copies of the trade
   rules stay the same.
4. **Add a guard:** a test beside the code, or a smoke check in a real
   browser, so the same problem can't come back unnoticed.
5. **Write it down** in the log, the same day.

## Recent examples (12 Dec 2026)

**18 Dec 2026, found by the founder on two laptops:** a take profit moved on one laptop never showed on the other, open beside it. That device only looked for changes when opened or shown again. It now checks every 10 seconds while in view, and trading changes appear without a reload. Guarded by `live-keys.test.ts` and the two-device checklist.

**18 Dec 2026, building the challenge safety stop:** the app knew the firm's news rule blocks closing trades only by finding the word "news" in the lock message. A new lock placed in front of it could have hidden the firm's rule. The news rule is now its own check, and only it can stop a close. Guarded by `safety-stop-engine.test.ts`.

| Problem                                                   | Fix                                                                                                                      | Guard                                                                    |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------ |
| No overall security review had been done                  | OWASP Top 10 check: page security rules, rate limits, a safer picture route, sandboxed note printing, test tool upgraded | Header and rate-limit tests; a blocked request checked in a real browser |
| Anyone could list profile-picture folders; no storage cap | Database fix approved by the founder                                                                                     | Checked live: listing returns nothing, pictures still load               |
| Nothing would warn the founder of an attack               | Security events in the logs, push alerts when they pile up                                                               | `security-alerts.test.ts`                                                |
| A trader could edit their own paper numbers               | The referee checks trades against real prices on the server                                                              | `trade-referee.test.ts`                                                  |
| Backtests were cheaper than real trading                  | Spread and commission in backtests                                                                                       | `backtest-costs.test.ts`                                                 |
| A trade could be typed in after seeing the move           | The server records each trade as it opens and closes; only those count as proven                                         | `trade-checks.test.ts`                                                   |
| The automatic backtest left out the spread                | Same spread as the paper account, on by default                                                                          | `auto-engine.test.ts`                                                    |

For the full list, open `docs/CHALLENGES_LOG.md`.
