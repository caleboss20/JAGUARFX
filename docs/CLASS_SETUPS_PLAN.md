# Live setups, and posts for chosen students (a plan, nothing built)

The founder, 19 Dec 2026: can a mentor "push a whole setup on live chart for them to see, every student to see, and also the
one that only specific students are given access to see"?

Screenshots to the whole class already work (`CLASS_POSTS_PLAN.md`). This plan adds two things to a post. Both need one
database change, which needs its own yes before it is applied.

## 1. A setup on the live chart

The mentor marks their own chart, then presses "Post this setup". The post holds the market, the timeframe, their markings,
an entry zone, a stop, up to three targets and **why**. A student sees it as a small chart in the post and presses "Open on my
chart": the mentor's markings appear over the live candles, in their own layer, and can be hidden. The student's own
drawings are never touched.

- While it is live, the post says in words "not there yet", "in the zone", "it has left" or "the idea is wrong now" (the
  price passed the stop). Worked out from prices Jaguar already has, never guessed when a price is missing.
- Markings are kept as time and price, at most 20, checked like every other text and number. Never code.
- **It never places an order.** The student decides, types their own risk, and the class rules check the order as always.
- The outcome stays on the post whatever it was, and a setup can't be changed after it is posted, only ended. So a mentor can't
  hide the ones that failed. A setup that was taken back still counts in their record.

### The danger, before it is built for real

"Buy here, stop there" sent to people who follow it can count as a trading signal or as advice, which may need a licence, in
Ghana and where the students live. It is question 7 in `legal/BRIEF_FOR_A_LAWYER.md`. Classes are hidden on the live site, so
building and testing is safe; **real students should not get live setups before a lawyer has answered.** What lowers the
danger: paper money only, the reason is required, no order button, no promise of profit, and the record shown honestly.

A choice for later, if the lawyer says no to live ones: the same post with a delay, or only after the setup has ended.

## 2. Everyone, or only the students you pick

Under "Who sees it": **Everyone in the class** (the default), **One level** (such as "Keep the rules"), or **Students I pick**.

- Someone who isn't picked sees nothing at all: not in the list, in a search, in the number for a month or topic, or by asking
  for its picture. The database decides it, in the one function every read goes through (`class_post_for_me`) and in the two
  that list.
- Students are never told who else got it, or that others got something they didn't.
- A level is turned into names when it is posted, so moving up later doesn't open or close old posts.
- Taking a student off later takes the post away from them. Adding one shows it to them.

The risk: a private post is also how a dishonest mentor would reach one student alone. "Report this mentor" stays on the page,
web addresses stay refused, and the post is kept after it is taken back.

## Order

1. Students I pick, for every kind of post: small, and safe to use straight away.
2. Setups on the chart, with their record.
3. "In the zone" as an alert outside the app, with the phone alerts.
