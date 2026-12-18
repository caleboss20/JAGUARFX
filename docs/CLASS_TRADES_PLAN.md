# Assignments, trades and photos in a class: the second database change

**Status, 18 Dec 2026: applied** to the real database on the founder's yes
(`supabase/migrations/20261219090000_class_trades.sql`). The screens are connected (see the end).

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

### The eight faults put in on purpose

All 152 checks passed the first time they ran. That proves little: checks that can't fail also pass. So the file was
broken on purpose, one fault at a time, on a copy, and the checks were run again. A check that stayed
quiet would have been a check to repair. None did.

| Fault put in                                                     | What it would have meant                      | Checks that failed |
| ---------------------------------------------------------------- | --------------------------------------------- | ------------------ |
| The "only your own trades" rule removed                          | Students read each other's trades             | 1                  |
| The "are you in this class?" question removed from reading       | Strangers and other mentors get an answer     | 4                  |
| Assignments still to come no longer hidden                       | Students see next week's work early           | 1                  |
| Cancelling allowed after the start                               | Trades lose the assignment they were made for | 3, then it stopped |
| A trade can be closed twice                                      | A student sends a better result later         | 6                  |
| The verdict ignores when the trade was first seen                | A trade typed in afterwards counts as proven  | 2                  |
| People who aren't signed in keep the right to call the functions | One protection fewer against strangers        | 1                  |
| Leaving the class doesn't stop the sharing                       | The mentor gets trades from someone who left  | 1                  |

### The timing

| Measured                                             | Size                           | Time                  |
| ---------------------------------------------------- | ------------------------------ | --------------------- |
| Reading every trade of a class, with its verdict     | 500 students, 17,204 trades    | 1.3 seconds, 35 pages |
| Working out the mentor's Students page (the browser) | 500 students, 16,870 trades    | 0.2 to 0.3 seconds    |
| The same                                             | 1,000 students, 33,740 trades  | 0.5 seconds           |
| The same                                             | 5,000 students, 168,700 trades | 2.0 seconds           |

These were on the founder's laptop with the database in memory. Over the internet each of the 35 pages also
takes a round trip, so the app must keep what it read and ask only for what changed since; the function is made for that
(`since`, `after_id`). A class holds 500 students at most, so 1,000 means two classes.

### On the real database, right after applying it

A dry run first showed that only this one file would be sent. Afterwards, read from the database itself:

- People who aren't signed in can call none of the 17 class functions, and read or write none of the 7 class tables.
- Signed-in people can call the 17, and none of the 13 helpers behind them. They can write to no table directly.
- Row-level security is on for all 7 tables, and the `private` part of the database is closed to the app.
- The four new columns are there. No class existed yet, so no data was changed.

**Not checked yet:** real accounts, and two people acting at the very same moment.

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

## The screens, tried with two people (18 Dec 2026)

Played in the browser on the stand-in, which runs the real database files in memory. Not yet on the real
database with real accounts.

| Step                                                                          | Result                                                                                 |
| ----------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| The mentor sets an assignment: 2 Bitcoin trades, at most 1% risk, must follow | Sent to the database when the class page opened                                        |
| The student presses "Trade for this class"                                    | Their class account opens with the class's $2,500, on the right market                 |
| The student types 2% risk                                                     | Refused: "Your mentor says this must be followed: the limit is 1%"                     |
| The student writes a web address in an answer                                 | Refused: "Leave web addresses out of your answers."                                    |
| The student buys with 0.5% risk                                               | Sent as open within 3.5 seconds                                                        |
| The mentor opens their dashboard                                              | "Efua Owusu, Buy BTC/USD, 0.49% at risk, opened just now", follows the rules           |
| The student closes it                                                         | Sent as closed within 4 seconds                                                        |
| The mentor opens the class                                                    | Nobody in a trade; 1 of 2 trades, -0.1R, both answers, "Jaguar is checking this trade" |

Photos, levels set by hand and a lost connection in the middle of sending were not part of this try.
