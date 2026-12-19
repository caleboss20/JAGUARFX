# Classes: where everything is

A mentor teaches a class; students trade for it with paper money. The folders follow the people:

```
classes/
  class-page.tsx      The Class page: decides whose side to show, nothing else
  class-choice.tsx    "Are you learning or teaching?", for someone new
  class-card.tsx      The card on the Dashboard

  mentor/             Only the mentor sees this
    use-classes.ts      their own classes, saved in the browser
    task-drafts.ts      assignments saved as drafts, seen by nobody else until posted
    components/class-frame.tsx   the side menu beside every page in a class, and its one button
    use-registration.ts who this mentor is, needed before the first invite
    use-members.ts      their students and the students' trades, from the database
    components/         mentor-pages.tsx is the way in; one file for each part of a page
    tests/

  student/            Only the student sees this
    use-joined.ts       the classes they are in
    use-class-desk.ts   trading for a class, inside the order form
    trade-report.ts     what the class still has to be told
    components/         learning-page.tsx is the way in
    tests/

  shared/             Both sides use this, so both sides always agree
    trade-view/         one trade on its chart, for the mentor and for the student (viewer.ts),
                        and what the mentor wrote about it (trade-talk.tsx)
    class-places.ts     every page's web address
    rules/              what a class, an assignment, a rule and a level are, and how they are checked
    results/            the figures: dashboard, progress over time, trades running now
    fixes/              corrected charts: the mentor's better version of a closed trade, and comparing
                        it with the student's (fix-page.tsx); made in mentor/components/fix-editor.tsx
    posts/              posts to the whole class: reading, checking, the card and the library
    server/             every call to the database, and reading its answers safely
    example/            the made-up classes
    components/         pieces that look the same on both sides
```

## Rules of the house

- `mentor/` and `student/` never import each other. What both need goes in `shared/`. ESLint refuses
  anything else (`eslint.config.mjs`).
- `shared/` never imports a side, except in a test.
- Tests sit in a `tests/` folder beside the files they test.
- Logic has no screen in it: a `.ts` file can be tested without a browser; a `.tsx` file only shows.

## How a trade travels

1. The student opens a trade in the order form. `use-class-desk.ts` has already checked it
   (`order-check.ts`) and hangs the assignment and the answers on it (`forClass`).
2. `trade-reporter.tsx` sees it in the student's account and sends it (`class-server.ts`). If the student
   chose "After I close it", only then (`live-choice.ts`). What they had drawn goes along (`keepChart`).
3. The database checks who is asking, the assignment and the times, then keeps it
   (`supabase/migrations/20261219090000_class_trades.sql`).
4. The mentor's page asks for news every 30 seconds (`use-members.ts`). A running trade shows under
   "Happening now" (`open-now.ts`) and opens on its chart (`one-trade.ts`, `trade-facts.ts`, `trade-page.tsx` with `review-chart.tsx`, `trade-details.tsx` and `trades-drawer.tsx`); a finished one counts towards the assignment (`class-rules.ts`).

## What to change together

| To change            | Also change                                                                                                          |
| -------------------- | -------------------------------------------------------------------------------------------------------------------- |
| A trade rule         | `trade-rules.ts`, `rules-form.ts`, `rule-switches.tsx`, `rules-explained.ts`                                         |
| A setting of a class | `class-rules.ts`, `class-form.ts`, `read-classes.ts`, and a migration: the database refuses settings it doesn't know |
| A page               | `class-places.ts`, then `mentor-pages.tsx` or `learning-page.tsx`                                                    |
