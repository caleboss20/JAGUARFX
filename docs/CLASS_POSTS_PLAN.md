# Posts to the whole class (the fifth class change)

**Status, 19 Dec 2026: the database change is written and checked, NOT applied.** It waits for the founder's clear yes.
File: `supabase/drafts/class_posts.sql`. The screens come after it.

The founder's words: "give mentor room to do what they want". So a post has no fixed kind. It is made of blocks, and any
one of them is enough:

| Block                                                            | Example from the founder                                               |
| ---------------------------------------------------------------- | ---------------------------------------------------------------------- |
| Title and words, with line breaks and emoji                      | "Don't trade the wick. Trade the close."                               |
| A flyer Jaguar draws from the words, or the mentor's own picture | "Losing is not an option"                                              |
| Up to 12 lines to fill in                                        | The one-page trading plan: what I trade, risk per trade, daily stop... |
| Up to 4 buttons to tap                                           | "Reply if you've been caught by a wick before"                         |

A post shows now or on a later day (up to 90 days), so a mentor can write a week of mornings on Sunday. Jaguar offers
ready-made ones; everything in them can be changed, and nothing is sent by itself.

## Who sees what

- **Students** see posts of classes they are in, and only their own taps and pages. Never another student's.
- **The mentor** sees how many saw a post, the count for each button, who tapped what, and the filled-in pages. Students
  must be told this above the lines, before they write.
- **Someone waiting, gone or never in** sees nothing. A stopped mentor's posts disappear for students.

## Safety

- No web addresses in any text: a flyer or post must not lead students to a bad site. Text in a picture can't be checked,
  so "Report this mentor" stays close by.
- Pictures: JPEG or WebP only (checked by their first bytes, never SVG), 300 KB at most, kept in the closed table. The app
  must redraw each picture before sending, which also removes where a photo was taken.
- 20 posts a day and 1,000 in a class.
- A post taken back disappears for students and is kept in case it was reported.

It also makes replies on trades come newest first when a class has more than 1,000, the open point from
`CLASS_TRUST_PLAN.md`.

## Ideas for the screens

- Lines Jaguar understands (risk, daily stop, sessions, no-trade times) can become guardrails: offered, never forced.
- Printing a filled-in page, and finding it again beside the student's plans.
- The same post to several classes, and a shelf of the mentor's own saved posts.
- A flyer is paper and ink, in Jaguar's style: no fire, no glow. The mentor's own picture can be anything.

## How it was checked

100 checks in `supabase/check_class_posts.mjs`, and twelve breaks made on purpose, all caught. The 134 checks of replies and
mentors still hold with it on top. Not tried: two people at the very same moment, and the real Supabase.
