# Assignments, trades and photos in a class: the second database change

**Status, 18 Dec 2026: written and tested, NOT applied.** It waits for the founder's yes. Nothing in
the real database has changed. The file is `supabase/migrations/20261219090000_class_trades.sql`.

## What it makes possible

1. A student sees the mentor's real assignments, once they start.
2. A trade the student makes for an assignment reaches the mentor.
3. The mentor sees whether Jaguar's own record agrees with that trade.
4. A student sees the level their mentor put them on.
5. Mentor and students can show each other their profile photo, if they want to.

## Who sees what

| Who                             | Sees                                                                                                              | Never sees                                                                      |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| The mentor                      | Trades made for their class: market, entry, stop, target, risk %, result %, times, strategy, answers, the verdict | The student's other trades, journal, notes, account, balance or profit in money |
| A student inside                | Assignments that have started, their own trades, their own level, the mentor's photo if it is on                  | Other students, their trades or photos; assignments still to come               |
| Waiting, refused, left, removed | Nothing of the assignments and trades                                                                             | That any exist                                                                  |
| Another mentor, a stranger      | Nothing                                                                                                           | That the class exists                                                           |

## Can a student cheat?

A trade is made in the student's own browser, so they could try to make one up. Jaguar's server already
writes down every trade it sees, each minute, by its own clock (`trade_checks`). The class compares the two:

| Verdict   | Meaning                                                                             |
| --------- | ----------------------------------------------------------------------------------- |
| proven    | Jaguar saw it open and close as it happened, the prices were real, it adds up       |
| late      | Real prices, but Jaguar didn't see it in time: it may have been typed in afterwards |
| wrong     | Jaguar's record says something else                                                 |
| unchecked | The prices couldn't be looked up                                                    |
| checking  | Still open, or not looked at yet                                                    |

Once sent, a trade can't be changed: not its stop, its answers or its result.

**What the verdict doesn't cover:** the stop and the balance, so the risk in % and the result in %. Those are the
student's word, fixed at the moment of opening. Enough for practice; say so if money ever depends on it.

## Photos

Nobody is made to show one. Only yes or no is saved. The picture itself is the one already in Settings,
at an address made from the person's own id, so nobody can show another person's photo or an outside
address. Leaving the class switches it off. As today, anyone who has a photo's exact address can open it.

## If something ends

| What happens                    | What stays                                                            |
| ------------------------------- | --------------------------------------------------------------------- |
| A student leaves                | The mentor keeps trades already made, and gets nothing new            |
| The mentor deletes it           | The class's copies go; students keep every trade in their own account |
| A student deletes their account | Their trades leave the class too                                      |

## Limits

500 assignments a class, 1,000 trades a student for one assignment, 6 answers of 500 letters.

## How it was checked

`node supabase/check_class_trades.mjs <folder with PGlite>` builds a database in memory and plays a mentor, another
mentor, students who are in, waiting, left and removed, a stranger and nobody: 152 checks. To be sure the
checks notice mistakes, eight faults were put in on purpose, and all eight were caught. A class of 500 students with
17,204 trades was read in full in 1.3 seconds. The first change still passes its own checks with this one written.

**Not checked yet:** the real database, and two people acting at the very same moment.

## Not in this change

- **Past charts** (the same moment for everyone). The candles still to come must be held back by the server, and showing
  stored prices to others needs the price supplier's permission.
- **Refusing a trade that breaks a "must follow" rule.** The order form does that; the database only records. A
  trade sent around the form is still marked and never counts.
- **Only verified mentors can teach.** Its own change, before classes go live.

## After a yes

1. Apply it to Supabase, then check the permissions there.
2. Connect the screens: send assignments, trade for the class, read trades, photos.
3. Try it all with real test accounts. Classes stay hidden on the live site until then.
