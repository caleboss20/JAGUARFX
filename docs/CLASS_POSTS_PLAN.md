# Posts to the whole class (the fifth class change)

**Status, 19 Dec 2026: applied after the founder's clear yes, and the screens are built** (classes are still hidden on the live
site). File: `supabase/migrations/20261219200000_class_posts.sql`. Live chart setups and posts for chosen students are
the next step: `CLASS_SETUPS_PLAN.md`.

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

## The library: old posts without scrolling

The founder (19 Dec 2026): on Telegram you can't get back to what a mentor wrote nine months ago without scrolling. Here
old posts are a library beside the class, with four ways in:

1. **Search.** A few letters are enough, and other forms of an English word count (closing finds close). A post needs
   every word typed.
2. **Jump to a month.** "March 2026, 14 posts".
3. **Topics** the mentor names themself: Entries, Mindset, Risk.
4. **Saved.** A student saves a post and finds it under Saved.

They work together ("wick", in Entries, before April). A student who joins today can read the whole library, so a
mentor's old lessons keep working for new students.

Ideas for later, not in this change:

- Beside a broken rule, the mentor's own posts on that topic: "Kojo wrote about this in March".
- "Start here": the posts a new student should read first.
- Search by meaning ("why do I close too early?"). That needs an AI service: its cost and privacy come first.
- Keeping saved posts after leaving a class. Today they stay with the class.
- Bringing in a mentor's old Telegram posts from Telegram's own export file: only their own words, never members'
  messages.

## Safety

- No web addresses in any text: a flyer or post must not lead students to a bad site. Text in a picture can't be checked,
  so "Report this mentor" stays close by.
- Pictures: JPEG or WebP only (checked by their first bytes, never SVG), 300 KB at most, kept in the closed table. The app
  must redraw each picture before sending, which also removes where a photo was taken.
- 20 posts a day, 5,000 in a class, 1,000 of them with a picture.
- A post taken back disappears for students and is kept in case it was reported.

It also makes replies on trades come newest first when a class has more than 1,000, the open point from
`CLASS_TRUST_PLAN.md`.

## Ideas for the screens

- Lines Jaguar understands (risk, daily stop, sessions, no-trade times) can become guardrails: offered, never forced.
- Printing a filled-in page, and finding it again beside the student's plans.
- The same post to several classes, and a shelf of the mentor's own saved posts.
- A flyer is paper and ink, in Jaguar's style: no fire, no glow. The mentor's own picture can be anything.

## The screens

- **Mentor, Posts tab** (`mentor/components/posts-tab.tsx`, `post-form.tsx`, `post-answers.tsx`): write beside what students will
  see, four ready-made posts, a screenshot picked or pasted with Ctrl+V, now or later, use again, take back, who answered.
- **Student, Posts tab** (`student/components/posts-tab.tsx`) with the library, and "new posts" on Today (`new-posts.tsx`).
- Shared: `shared/posts/`. A picture is drawn again in the browser (at most 1,800 pixels wide, under 300 KB) and fetched only
  when it comes on screen. A half-written post's words survive a reload; its picture has to be picked again.

**Templates, as pictures (19 Dec 2026).** The founder sent two more posts from a channel they follow (mark the Asian range
before London; stop watching your profit) and said the list of template names looked "too raw and boring". Now ten templates
show as cards with a drawing of the idea, and the same drawing is on the flyer students get. Words and drawings are Jaguar's
own, never the other mentor's. A mentor can change everything, pick another colour or drawing, and save any post
as their own template (up to 60, `mentor/post-shelf.ts`), for all their classes.

- The drawings are code (`shared/posts/flyer-art.tsx`): sharp at every size, no picture to download, no licence. One colour
  each, because green and red mean real profit and loss only.
- The database keeps a flyer as one short name, colour then drawing ("inkrange"), so no database change was needed.
- Picking a template never loses what was typed: "Bring back what I wrote".

Ideas: photos for motivation posts (free ones need choosing, and their licence written down); a button in the post that
**does** the thing, such as "Draw the Asian range on my chart" or "Hide my money while I trade". Telegram can't do that.

Not built yet: the same post to several classes at once, printing a page, and offering a plan's lines as guardrails.

## How it was checked

**Applied and read back (19 Dec 2026):** the dry run showed only this file; afterwards both tables closed with row security on, 0
inner functions open, 0 functions open without signing in, 0 functions without a fixed search path.

**Two made-up people on the stand-in database:** a 1920 by 1080 screenshot (63 KB PNG) became 24 KB and stayed 1,800 pixels
wide; the student saw three posts and not the one for tomorrow; a web address in an answer was refused; taps, answers and
saved posts survived a reload; the mentor read them; a post was taken back. No console errors. **Bug found and fixed:** a post
sent a moment ago said "Shows on" and hid its counts, because the page compared it with the time it was opened.

135 checks in `supabase/check_class_posts.mjs`. Nineteen breaks made on purpose: twelve on posting and reading, seven on
the library. Eighteen were caught at once. One, counting another student's saved posts, was not, so a check was added and
it is caught now. The 134 checks of replies and mentors still hold with it on top.

With 5,000 posts in one class, in the test database on the founder's computer: newest 100 in 18 ms, a search in 8 ms, an old
month in 8 ms, the list of months and topics in 22 ms. Not tried: two people at the very same moment, and the real
Supabase, where the way over the internet comes on top.
