# How Jaguar works

The whole of Jaguar explained in plain English, for the founder and anyone who
joins later. It's written as we build: **every change to Jaguar updates the
part it touches, in the same commit.**

Read it in order the first time:

| Part                                             | What it covers                                                                                                                                       |
| ------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| [1. The app](1-the-app.md)                       | What a trader sees and does: every page, the accounts (practice, Wild, Apex, challenges), and the main habits Jaguar teaches                         |
| [2. The engine](2-the-engine.md)                 | What happens underneath: where data lives, how prices and candles arrive, the chart, the simulated broker, the server watcher, Hunt and phone alerts |
| [3. Security](3-security.md)                     | How Jaguar is protected, in plain words: who can read what, the page rules, rate limits, alerts, the referee, and what's still open                  |
| [4. Problems and fixes](4-problems-and-fixes.md) | How we handle bugs, and where every solved and open problem is recorded                                                                              |

Other records this guide points to:

- `docs/SECURITY.md`: the security findings register (each finding, its severity and its status).
- `docs/CHALLENGES_LOG.md`: every problem met, its cause, the fix and the guard (the founder shows it to investors).
- `IDEAS.md`: every product idea; section 11 is the build list.
- `CLAUDE.md`: the rules for whoever writes code here (people or AI).

Last updated 12 Dec 2026.
