# Corrected charts: the plan

Asked for by the founder on 18 Dec 2026, and again on 19 Dec: "mentor must be able to send a corrected version as a real chart
to a student, or many students if they want to, so the student can compare the mentor's markings with their own saved."

**Status: the database change is applied (19 Dec 2026, after the founder's clear yes) and read back: three tables closed to
everyone, nothing callable without signing in.** File: `supabase/migrations/20261219230000_class_corrected_charts.sql`. Checks: `supabase/check_class_corrected_charts.mjs`.

## What it does

1. **The student's chart is kept with their trade.** When they trade for the class, Jaguar saves what they had drawn: the
   market, the timeframe, their lines and indicators. Until today only the entry, stop and target reached the class.
2. **The mentor presses "Make a corrected version".** The student's chart opens as a copy. The mentor moves, adds or removes
   lines with the normal tools, drags a better entry, stop and target, pins words to candles, and types whatever they like.
3. **Send it** to that student, to a few they pick, or to the whole class.
4. **The student compares.** One chart, three buttons: **Mine**, **Mentor's**, **Both**. Same candles, same zoom, so the
   difference jumps out. Beside it, in words: "Stop: 46,459 to 46,320". And what each trade would have made, in R.

## Who sees what

| Who                           | Sees                                                                | Never sees                     |
| ----------------------------- | ------------------------------------------------------------------- | ------------------------------ |
| The student whose trade it is | Their own chart and the corrected one, side by side                 |                                |
| Other students it was sent to | The corrected chart, with their own lines on that market to compare | Whose trade it was             |
| The mentor                    | Both, who opened it and what they answered                          | Balance and dollars, as before |
| Students it wasn't sent to    | Nothing                                                             | That it exists                 |

## Rules that keep it safe

- **Only about a trade that has closed.** A "corrected version" of a running trade would be an instruction to trade, which may
  need a licence (question 7 in `legal/BRIEF_FOR_A_LAWYER.md`). About the past it is a lesson.
- **The student's chart is honest.** It can change while the trade runs. After it closes the chart stays as it was, so nobody
  can draw the right lines after the lesson. One that arrives late (no internet) is taken once, for 7 days.
- **The student's version is never changed.** A corrected chart is a copy with its own place.
- The stop and target have to make sense for a buy or a sell. Words refuse web addresses. Charts are checked for size and
  for what is in them, and read back as untrusted data.
- 50 a day and 2,000 in a class; 10 pinned notes on each.
- The mentor can take one back. A copy stays for a report.
- The student is told, where they trade, that the mentor sees what they drew.

## How it could fail

- **The student's lines don't come along,** so there is nothing to compare. Then "Mine" shows the trade's own levels and says so.
- **Two charts on top of each other become a mess.** So "Both" shows the student's lines faded, and only there.
- **A whole class sees one student's mistake.** The name never travels; the screen reminds the mentor not to write it.
- **Candles differ between two price sources.** A chart is kept as market, timeframe and moment; both load the same candles.

## Order

1. This database change (done).
2. Keep the student's chart with each class trade (built 19 Dec 2026; drawings only, indicators later).
3. The mentor's screen: copy, change, type, send to one (built).
4. The student's screen: Mine, Mentor's, Both, and the differences in words and R (built).
5. Sending to several or to the whole class (built).
6. Then "Walk me through it": the pinned notes played one by one over the replay.

## How "what each one made" is worked out

From the moment the student's trade opened, on the candles that really came: the corrected trade fills when the price first
touches its entry, then ends at its stop or target (`fixes/play-out.ts`). If one candle touches both, the stop counts. No
costs. It says "The price never came to this entry" when that is so. In a corrected chart `until` is the moment the trade began.

## The screens, tried (19 Dec 2026)

A made-up mentor and two students on the practice server: a trade placed on the Trade page with a line drawn, the chart kept
with it, corrected, a draft kept over a reload, sent to the whole class, compared by its student, opened by the other one
without the name, answered, and counted for the mentor.

- **Caught:** placing a note by clicking on a drawn line selected the line instead.
- **Caught before it could happen:** a line with a web address in its label would have made the database refuse the whole
  chart; only that line stays behind.
- **Nothing left behind:** comparing a chart saves nothing in the student's browser.

## How it was checked (19 Dec 2026)

On a throwaway database in memory, nothing real touched: 111 checks, with the 135 posts, 134 trust and 152 trades checks still
good with it in place. 18 breaks made on purpose: 17 caught at once; one (a table left open) was hidden behind the closed
schema, so a check on the table's own lock was added and now all 18 are caught. The newest 200 of 2,000 corrected charts load
in well under a second and a half. Not tried: the real Supabase.
