# Order types and lessons: the third database change

**Status, 19 Dec 2026: applied** to the real database on the founder's yes
(`supabase/migrations/20261219140000_class_lessons.sql`). The screens come next.

## What it makes possible

1. The mentor sees how each trade opened: market, limit or stop.
2. A rule "limit orders only" (or any mix), as a mark or a must.
3. Analytics by order type.
4. A lesson with an assignment: the mentor's words and an example chart they marked.
5. "Mark it" practice: students mark a chart instead of trading. It works for any way of teaching, because lines **and
   indicators** are kept: break of structure, liquidity, order blocks, moving averages, RSI.
6. The mentor sees everyone's marks. Names can be hidden on screen.
7. A student sees the mentor's own marks only after sending theirs, so they think first.

## Who sees what

| Who                                                | Sees                                                                                 | Never sees                                      |
| -------------------------------------------------- | ------------------------------------------------------------------------------------ | ----------------------------------------------- |
| The mentor                                         | Their lessons, everyone's marks and notes, the order type of class trades            | Other practice, account names, balance, dollars |
| A student inside                                   | The lesson once it starts, their own marks, the mentor's answer after sending theirs | Other students' marks; an answer before sending |
| Waiting, left, removed, another mentor, a stranger | Nothing                                                                              | That it exists                                  |

## Good to know

- **Nothing saved is changed or deleted.** Old trades keep "not recorded" for the order type.
- The order type is the student's word, like the stop. Jaguar's own record doesn't hold it.
- Marks are sent once. After that the mentor can fix the words of the lesson, not the chart.
- Charts are kept as market, timeframe and moment with what is drawn, never as prices.
- Web addresses, hidden characters and very large charts are refused. The app still treats drawings as untrusted.
- Limits: 3,000 letters a lesson, 1,000 a note, 100 drawings and 20 indicators a chart.

**Not in it:** the mentor's reply to a trade or to marks, voice notes, dollars and balance, online status, and lessons that open
by level. Each needs its own design.

## How it was checked

On a throwaway database in memory, nothing real touched:

- `check_class_lessons.mjs`: 105 checks, all good.
- `check_class_trades.mjs` with the draft on top: the 152 earlier checks still hold.
- Seven breaks made on purpose, each caught: the answer shown early (3 checks failed), students seeing each other's
  marks (1), a lesson readable before it starts (1), the order type changed later (2), text in drawings not checked (8),
  anyone writing a lesson (3), the chart changed under sent marks (2).
- Not tried: two people at the very same moment, and the real Supabase.

After applying, read from the real database: a dry run had listed only this file; the new tables have row level security
on and no one signed in or out can read or write them; only signed-in people can call the four new functions; the old
inner function is closed to everyone. There were no classes in it yet (0 before, 0 after). The Supabase tool's newest
version (3.7.0) has no Windows build, so 2.122.1 was used: `npx supabase@2.122.1`.
