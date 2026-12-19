# Trust: replies, registered mentors, reports (the fourth class change)

**Status, 19 Dec 2026: applied, after the founder's clear yes.** File: `supabase/migrations/20261219160000_class_trust.sql`.
Read back from the real database: the four tables closed to everyone (row security on), no inner function callable, nothing
callable without signing in, 0 mentors and 0 staff.

**Screens built the same day:** registering (`/class?view=register`, asked before the first invite, not before: a mentor
may build a class first), writing on a trade, "Only say I saw it", taking back, the student's two answers, "wrote about a
trade" on the student's page, "questions about what you wrote" on the mentor's Today, who teaches on the join page, and
"Report this mentor". Tried with two made-up people on a practice server.

**Not built yet:**

- A page for staff to check mentors and read reports. Until then nobody can be verified, so every mentor has 5 students.
- Marking many trades as seen at once. (Picking the exact spot on the chart was built on 19 Dec 2026: see below.)
- A class with more than 1,000 replies: the first look gets the oldest 1,000 and those of the last 30 days. The next
  database change should give them page by page.

## Pins: words on the exact candle (19 Dec 2026, built)

"Pin it to a spot on the chart" under the mentor's words, then a click on the candle. A click near a candle's high, low,
open or close lands exactly on it; dragging still moves the chart; Esc stops. The pin has a number, the same as beside the
words, and opens them on the chart. The student's chart opens on the newest pin they haven't answered.

- **Kept as time and price,** never pixels, so a pin stays on its candle on every timeframe. A spot further back than the
  open candles switches to the smallest timeframe that reaches it.
- **A replay gives nothing away:** a pin shows only once its candle does.
- **A pin that arrives live** appears where it is, and never moves a chart the student is looking at.
- **No database change:** `spot_at` and `spot_price` were there. It refuses a spot in the future, or half of one.
- Code: `charting/chart-pins.ts` (maths), `trade/components/pin-layer.tsx` (drawing and placing),
  `classes/shared/trade-view/reply-pins.ts` and `use-reply-pins.ts` (replies to pins).
- **The mentor picks the pin they like** (the founder: "this one looks like google map pins"): pushpin, flag or marker, in
  five colours, never green or red (`charting/pin-look.ts`, `trade/components/pin-shape.tsx`). Remembered for that person; the
  student sees their own choice until the database keeps the mentor's.
- Not in it: pins in the saved picture of a chart, and placing one with the keyboard only.

## What it makes possible

1. **The mentor answers on a trade,** also on one exact spot of the chart, and can take a reply back.
2. **"Your mentor saw this",** for many trades at once.
3. **The student answers "Got it" or "I have a question".** Not a chat: free messages wait for quiet hours and a minimum
   age, as the founder decided.
4. **Mentors register:** name, academy, channels, years, students, style. They start at once with **5 students** in all
   their classes together; a sixth waits, and nobody is lost.
5. **Verified** by staff after one look: no limit, and students see it before they join. It means "this is who they say
   they are", never "a good trader".
6. **Students report a mentor:** asked for money, asked for a password, rude, pretends to be someone, other. The mentor is
   never told. Staff don't see who sent it.
7. **Stopped mentors** can't write, invite, let in or change anything, and get no new trades. Students keep their own.

## Who may do what

| Who             | Can                                                             | Can't                                                                     |
| --------------- | --------------------------------------------------------------- | ------------------------------------------------------------------------- |
| Starter mentor  | Everything in a class, for 5 students                           | Make themselves verified; pass the limit with two classes or open joining |
| Verified mentor | The same without the limit                                      | Change the name and channels that were checked                            |
| Student         | Read replies on their own trades, answer with two words, report | Read another student's replies; write free text to the mentor             |
| Staff           | See registrations and reports, verify, stop                     | Verify themselves; see who reported                                       |
| A stranger      | Nothing                                                         |                                                                           |

**Staff starts empty.** Putting the founder's account in it is a separate step that needs its own yes.

**First, in Supabase:** email confirmation has to be on (SECURITY S9). Until then every email counts as confirmed.

## Not in it

Alerts outside the app (push or email), helpers and an academy's logo, voice notes, corrected charts. In the app, "someone
wants to join", "your mentor wrote" and "due soon" can be shown from what it reads anyway.

## How it was checked

On a throwaway database in memory, nothing real touched:

- `check_class_trust.mjs`: 134 checks, all good. The 152 trades checks and 105 lesson checks still hold with it on top.
- Ten breaks made on purpose. Nine were caught at once. One, an old inner function left callable, was hidden by a second
  lock (the closed schema), so a check on the lock itself was added; now all ten are caught.
- Not tried: two people at the very same moment, and the real Supabase.
