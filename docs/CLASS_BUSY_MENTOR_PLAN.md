# The busy mentor, and a smooth first day: the plan

**Status, 19 Dec 2026: agreed with the founder and saved. Nothing here is built yet.** Update a line when it ships.

The mentor we build for has 40 students, a job and their own trades. **Goal: a class looked after in about 10 minutes
a day.** Everything automatic is off until the mentor switches it on.

"Database: yes" means a new change that is written, checked and shown to the founder first, and applied only on a
clear yes.

## 1. Fix the first day

**BUILT 19 Dec 2026**, except the last row (it needs the database).

Found by walking a new mentor and a new student through the app (all 12 findings: `CHALLENGES_LOG.md`).

| Problem                                                                                             | Fix                                                                                    | Database |
| --------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- | -------- |
| "What brings you to Jaguar?" interrupts both, with no answer for teaching or learning with a mentor | Add both answers; don't ask someone who came through a class link or "Become a mentor" | No       |
| The mentors' page promises gold, which is switched off                                              | Take gold off that page until it is back                                               | No       |
| A student waiting to join shows only further down the page                                          | Say it at the top, with "Let in" there                                                 | No       |
| The student sets guardrails before the first class trade, though the mentor set rules               | Start from the class rules on a class account; the student can still make them tighter | No       |
| "Not started" beside a student who is in a trade                                                    | Say "In a trade"                                                                       | No       |
| "1 : 2" is told it isn't at least "1 : 2"                                                           | Compare the same rounded number that is shown, and suggest a target that passes        | No       |
| The mentor can watch a trade but not answer it                                                      | Notes and a corrected chart (part 4)                                                   | Yes      |

## 2. Drafts (asked for by the founder) — BUILT 19 Dec 2026

Built in `mentor/task-drafts.ts` (tests beside it), `use-drafts.ts` and the assignment form. Tried in the browser:
saved half finished, kept after a reload, nothing reached the class, then posted after the question, and the draft
was gone.

Today an assignment goes to students when it is set, or on its first day, and can't be taken back once it started.

- Two buttons: **Save as draft** and **Post to students**.
- A draft can be half finished. Only the mentor sees it.
- **See it as a student** shows exactly what they will get.
- Posting asks first: "Post to 24 students in London Morning Class?"

Drafts stay in the mentor's own save, so no database change. Check before shipping: a draft never reaches the class,
survives a reload and another laptop, and an old or damaged one doesn't break the page.

## 3. Setting work faster

- **One assignment, many classes:** write it once and tick the classes it goes to.
- **A whole course in order:** prepare 8 weeks once; each week posts itself on its day.
- **From the chart:** on a good setup, press "Make this an assignment".

Database: not expected for the first two; check the third when it is designed.

## 4. Checking trades faster

- **Today page:** who wants to join, who broke a rule, which trades to look at, what is due. Empty means done.
- **Trades already sorted:** "Kept every rule", "Broke a rule", "Worth a look". Mark the good ones as seen all at
  once and open only the few that matter. "Worth a look" needs a plain, written rule, so a mentor can trust it.
- **Answer many at once:** "9 students risked too much" gets one reply that reaches all nine. Often-used replies can
  be saved.
- **Notes and a corrected chart** on one trade, sent back to the student.

Database: yes for anything a student receives. The Today page and the sorting can start without one.

## 5. Jaguar does it, if the mentor allows it

- **Reminders:** students who haven't started get one two days before the due date.
- **Automatic steps:** for example a pause after three losses, or the next level when a student meets the goal.
- **Sunday report:** the most common mistake, who improved and who went quiet, ready for Monday's lesson.

Database: yes for reminders and steps. The report can be made from what the mentor already sees. A pause must be shown
to the student before they join, with the reason and when it ends.

## Order

1. Drafts. 2. The first-day fixes that need no database change. 3. Today page and sorted trades. 4. Many classes and
   the course. 5. One database change for notes, replies and corrected charts. 6. Reminders, pause and levels. 7. Sunday
   report and assignments from the chart.

Both mentors who answered our questions check work by hand, through screenshots or screen recordings
(`MENTOR_RESEARCH.md`). Time a real mentor before and after, to see if 10 minutes a day is true.

## What mentors might pay for one day (thinking only, 19 Dec 2026)

**No payment features until the founder asks.** Prices below are guesses to test, not decisions.

**The rule: charge for the mentor's time, never for a student's safety.** Students are always free. Checking rules,
must-follow rules and the pause after losses stay in every plan.

| Plan    | For              | Price idea   | Automation inside                                                          |
| ------- | ---------------- | ------------ | -------------------------------------------------------------------------- |
| Start   | Up to 5 students | Free         | Drafts, rules checked, one class                                           |
| Mentor  | Up to 15         | $45 a month  | Sorted trades, saved replies, reminders                                    |
| Pro     | Up to 40         | $99 to $149  | Course that posts itself, one answer to many, early warning, Sunday report |
| Academy | Up to 100        | $199 or more | Helpers with their own logins, own logo, progress report for each student  |

The founder's idea was $45, $149 and $199. $149 and $199 are close together, so one would be ignored; $45, $99, $199
gives clearer steps. Per student that is $3, about $2.50 and $2. AlgoBars asked $3 per active student (read
18 Dec 2026).

**What is worth most:** sorted trades (time), early warning when a student goes quiet (a kept student pays again), a
course that can be sold again, and access that ends on its date. The last one was the first mentor's biggest pain; a
date that ends access moves no money.

**How it could fail:** a wrong automatic message in the mentor's name; automation nobody switches on; charging before
anyone proved it saves time; selling on price data we have no licence for. Guards: every automatic step shows its
reason and can be undone, messages wait for the mentor's yes at first, and time saved is measured with real mentors.

**Before charging:** licensed prices, checked mentors, the outside security test, and 3 to 5 mentors using it weekly
who say what they would pay. Nobody has been asked yet.

## Students who grow, and mentors who earn trust (ideas, 19 Dec 2026; not started)

**The loop:** a student improves, can see it, and the mentor has honest proof to show the next student.

1. **One thing to fix this week:** the costliest habit in their own class trades, in plain words, with one step.
2. **You then and now:** first 10 class trades beside the last 10: rules kept, risk, losses cut on time.
3. **Your mentor saw this:** a short reply on a trade, and "seen" when there is no reply.
4. **Think like your mentor:** decide on a past chart first, then see what the mentor did and why.
5. **Waiting counts:** streaks reward kept rules and days with no good setup. Never reward trading every day.
6. **A hard day plan:** after a bad day, what happened, half the risk, and the next small step.
7. **Skill record:** "kept every rule in 46 of 50 trades", checked by Jaguar, shared only if the student chooses.
8. **The mentor's public class record:** how many students started, finished and kept the rules better by the end.
   Includes those who left, needs at least 10 students, shows no names without a yes, and never shows profit.

**Avoid:** profit leaderboards (they reward big risks), daily-trade streaks, invented praise, income claims.
First: 2, 1, then 3. Both 1 and 2 use trades Jaguar already has; 3 needs the database change for replies.

**Setup card:** a mentor's entry range, leverage, targets and stop on every student's chart, with "in the range",
"not there yet" or "you missed it". Paper only. Live setups can look like trade signals: legal advice before
charging for them.

## If you were the king of mentors (ideas, 19 Dec 2026; not started)

The problem: there is only one of you. First to build: 4. Hardest to copy: 2.

1. **Teach it my eye:** the mentor marks charts "take" or "skip" with a reason; students are asked the same before
   they trade. Starts as the mentor's own written checks; AI only after the security work.
2. **Do my rules work?** Which rules go with better results in this class. Says "not enough trades yet" when few,
   and that a link is not proof of a cause.
3. **Class radar:** how many students hold the same trade, and one message to all before big news.
4. **This week's mistakes as Monday's lesson:** five real trades with one mistake, names hidden, in order.
5. **Ready for real money?** For example 50 trades, rules kept and a bad week survived, then the mentor signs.
   It says good habits, never future profit.
6. **Grow my own teachers:** a student who mastered one skill helps two beginners with it, if both agree.
7. **Answer once:** a repeated question shows the mentor's own earlier answer first.

Second round:

8. **Two-minute check-in:** before the session each student says what they wait for and when they stay out; the
   mentor sees the class's plans in one list.
9. **Trade it again:** a losing trade comes back days later as a past chart, with the market hidden.
10. **Explain it back:** after a lesson, the student marks the idea on a fresh chart; the mentor sees who didn't get it.
11. **The same trade, 40 ways:** everyone's entry and stop for one setup on one chart, names hidden.
12. **The quiet student:** who stopped asking, trading or opening lessons, with a kind first message ready to send.
13. **What I said, what they did:** a lesson's main point, and how many did it in their trades that week.
14. **A lesson that fits the student:** each gets the practice for their own weakest rule, chosen by the mentor's list.
15. **The handover:** a mentor who is ill or travelling lends the class to a trusted mentor for set dates.

## Getting students, and reaching every student (ideas, 19 Dec 2026; not started)

**Feedback:** the founder showed a mentor the ideas; he called them all smart and said to build. Encouraging, not yet
proof: he hasn't picked one, tried one or said what he would pay.

1. **Try my class for a week:** one lesson and one assignment, then join or leave. The mentor sees who is serious.
2. **Where do I start?** Five past charts place a new student on the right level.
3. **Voice note on a candle:** 20 seconds, in any language, on the exact spot. Uses far less data than a video.
4. **Phone companion:** read the mentor's reply, answer the check-in, let students in. Trading stays on a big screen.
5. **Safe mentor promise:** on every class, "a mentor never needs your broker password or to trade your money", with
   a way to report one who asks.
6. **Study partners:** two students who agree see each other's kept rules, never their money.
7. **After the class:** a graduate keeps the record and lessons, and can come back for a monthly check.

## Learn from my mistakes (the founder's own story, 19 Dec 2026; not started)

The founder learned from a mentor's free videos, where he told his own mistakes from years before and what changed.
Hearing them early kept the founder on the right path and led to building Jaguar.

1. **My mistake, so you skip it:** the mentor saves a mistake in four parts: what I did, what it cost me, what
   changed, the rule I trade by now. Their own losing chart can go beside it.
2. **At the right moment:** when a student is about to do the same, or just did, the mentor's story shows once. It
   advises; the student can go on.
3. **The rule has a reason:** each class rule can carry the story behind it.
4. **Students' turn:** a student writes their own in the same four parts. Shared only if they choose.
5. **How far you are:** the mentor's path with its hard months, so a beginner knows that struggling is normal.

Never use a well-known mentor's name, face or words in Jaguar without their written yes.

## The right lesson at the right moment (ideas, 19 Dec 2026; not started)

1. **The mistake map:** which mistake students usually meet in which week, learned from past groups, so the mentor
   teaches it the week before. Needs several groups first; shows no names.
2. **Letter to myself:** written on a calm day, shown to the student after losses, in their own words.
3. **The storm room:** the class plays a famous wild market day together, candle by candle, hidden until the end.
4. **Watch me think:** the mentor plays a past chart and says each thought on its candle, also "I'd do nothing here".
5. **Day 1 box:** the first trade and the reason for it, kept closed and opened on day 90.
6. **Family tree:** a graduate who becomes a mentor can show who taught them, if both agree.

## Closer mentor and student (ideas, 19 Dec 2026; not started)

1. **Know my student:** why they trade, their biggest fear, the time they have. The student writes it and can change
   or hide it; the mentor sees it beside their trades.
2. **The promise:** each writes one line when the class starts ("I'll answer within 2 days", "I'll risk 1%"). Both see it.
3. **I'm stuck:** one press sends the chart and one question. The student sees "seen" and when an answer is likely.
4. **Proud of you (agreed by the founder):** Jaguar tells the mentor about a real step ("first week with every rule
   kept") and suggests a few strong lines built on that fact. The mentor picks one, changes it or writes their own, and
   presses send. Jaguar never sends by itself. Suggestions differ each time, so two students don't get the same words.
5. **Trade beside me:** mentor and student each mark the same chart alone, then both open at once and compare.
6. **Ten minutes together:** the student books one of the mentor's free slots and brings one trade.
7. **Teach me back:** the student rates a lesson clear or not, privately. The mentor learns too.

**Agreed by the founder (19 Dec 2026), needed before any private message between mentor and student:**

- Messages stay inside Jaguar, with report and block.
- The mentor sets quiet hours.
- No broker passwords and no sending money: say so in the chat, and warn when a message looks like it.
- A minimum age is decided before private messages open. The age itself is still open: ask a lawyer.

## Why a mentor would never go back (ideas pasted by the founder, 19 Dec 2026; not started)

Three headaches to remove: checking the same things again and again, teaching the same setup by copy and paste, and
students leaving. "Have" says what Jaguar already does.

| Idea                                                                                                              | Have                                                                                          | Missing                                                                                 |
| ----------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| **Needs attention queue:** only trades that broke a rule or failed an assignment; the good ones marked as checked | Rules checked on every trade; broken ones first when a bar is opened; "Needs you" on students | One list of trades, marking them as seen, and trades opened during big news as a reason |
| **Pin and voice note on a candle,** or a quick tag ("Chased candle", "Moved stop")                                | The trade on the full chart                                                                   | Pins, voice, tags, and sending them back                                                |
| **Mentor against student on one chart:** the mentor's setup over the student's trade                              | Full chart with drawing tools for the mentor                                                  | Sending the marked chart to the student                                                 |
| **Copy my setup in one link:** checklist, indicators, rules and limits ready when a student joins                 | Rules, questions, balance and markets come with the class                                     | Indicators, chart layout and drawings; the student sees what changes and can say no     |
| **Graduation and certificate:** a goal such as 5 assignments and 20 trades with no broken rule                    | Levels with goals                                                                             | The certificate, the mentor's logo, a page that proves it is real                       |
| **Class board ranked by discipline:** rules kept, then average R                                                  | Both numbers, in Analytics                                                                    | The board; students choose to appear, and a minimum number of trades                    |
| **Five-minute phone view for mentors**                                                                            | Nothing: the platform asks for a bigger screen                                                | A small phone page: who waits, broken rules, a reply                                    |
| **Academy seats:** free for learners, mentors pay past 10 active students                                         | Nothing, on purpose                                                                           | No payments until the founder asks; the earlier table said free up to 5, so choose one  |

Watch for: "auto-verified" must not promise more than was checked (the stop and the balance are still the student's
word); a certificate says rules were kept, never that the holder will profit; average R in a ranking can still reward
luck, so rules come first.

The paste asks what to specify first. Suggested: the queue with tags and pins, because it needs the same database
change as order types and lessons. Then copy my setup. Then recruiting the first 5 to 10 mentors, with those two to show.

## One journal, two kinds of practice (the founder's own idea, 19 Dec 2026; not started)

A student practises alone on Jaguar and also trades for a class. The journal should show which trades are which, and
let them see both together if they want.

- **Three views:** My practice, Class (one for each class), and Both together.
- **Each day's box in Both** shows the total and where it came from. The founder's example: 4 losses in own practice and
  3 wins, 1 loss in class on the same day reads "8 trades, 3 won, 5 lost", then "Practice 0 of 4" and "Class 3 of 4".
- **Together is only a view.** Nothing is moved or joined in the saved trades, so switching back is always possible.
- **What it can teach:** "You keep the rules in class but not alone" may be the most useful line in the journal.
- **Privacy:** the mentor still sees class trades only, also when the student looks at both.
- **Care with money:** the accounts can have different balances, so together the day adds up in R and wins; dollars are
  shown for each account apart.

Trades already say which class they were made for (`forClass`), so this should need no database change.

## Registering as a mentor (the founder's idea, 19 Dec 2026; not started)

Being a mentor should be a registration, not a switch, so the word carries weight. It answers "anyone can become a
mentor at once" (GAP_REVIEW.md, number 4).

**The founder's flow**

1. **A place of its own** ("Register as a mentor"), apart from the student sign-up.
2. **A few questions:** full name and academy; where they teach (Telegram, X, Instagram, YouTube); years trading and
   teaching; how many students now; what they teach.
3. **Starter mentor at once,** for up to 5 to 10 students, so nobody waits days to try it.
4. **Verified mentor** after one check: more students and a badge.

**Suggested changes**

- **One account, not two logins.** A mentor also practises and may learn from another mentor. The mentor right is kept in
  the database and checked there on every class function; the app's screens only follow it.
- **Never a column the person can change themselves,** such as a role in their own profile. A closed table that only the
  founder's review writes to.
- **Starter means 5 students,** with "Not verified yet" shown to anyone who opens the invite. Otherwise a fake mentor still
  reaches ten people with Jaguar's name behind them.
- **Prove the channel is theirs:** Jaguar gives a short code to put in the channel's bio for a minute, then a person looks.
  Links are shown as text to the reviewer, never opened by the server.
- **Verified means "this is who they say they are",** never "a good trader". The badge says so in words.
- **First:** email confirmation must be on (SECURITY S9), and students need "Report this mentor".
- Phone checks cost money for each message; leave them until needed.

Needs: a database change (shown first), the questions page, a review page only the founder can open, and the 5-student
limit inside the database.
