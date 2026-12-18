# How students will join a class

**Status, 18 Dec 2026:** the first half, joining and approving, is in the database
(`supabase/migrations/20261218150000_class_joining.sql`), added on the founder's yes. It passes
`supabase/check_class_joining.mjs` on a throwaway database, and on the real one the permissions, the
row security and the vault key were checked. The screens are built (`/join/...`, and Let in, Refuse,
Remove on the class page) and were tried from start to finish against that same file on a throwaway
database. Still to check with real test accounts: the whole path with the confirmation email, and two
students taking the last place at the same moment. Assignments, trades and photos come in a second file, applied on 18 Dec 2026:
`docs/CLASS_TRADES_PLAN.md`.

**Done by the founder, 18 Dec 2026:** `https://jaguarfx.vercel.app/join/**` is in Supabase (Authentication, URL
Configuration, Redirect URLs), so the confirmation email can bring a new student back to the invite.

## Who can see what

| Who                             | Sees                                                                                             | Never sees                                                       |
| ------------------------------- | ------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------- |
| The mentor                      | Their own classes; each student's chosen name, and whether they are waiting, in, refused or left | A student's email, own accounts, journal or notes; other classes |
| A student with the link         | The class's name, mentor, rules and levels                                                       | Who else is in it, and how many                                  |
| A student, waiting or in        | The same, and their own place                                                                    | Other students                                                   |
| Someone signed in, with no link | Nothing                                                                                          | That the class exists                                            |
| Someone not signed in           | Nothing                                                                                          | That the class exists                                            |

A refused or removed student can't ask again; one who left can, with the link and code.

## What a student does

1. The mentor sends Jaguar's own link: `/join/` and 32 random letters and digits.
2. The student opens it, signs up or logs in, and sees the class: its name, the mentor, the rules.
3. They type the code the mentor gave them separately.
4. The mentor approves them, unless they turned approval off.

The link alone shows the class and gets nobody in. The code alone leads nowhere.

## How it is protected

| Danger                                 | Protection                                                                                                                                                                        |
| -------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Someone guesses a link                 | It has 2^128 forms: more than anyone could try                                                                                                                                    |
| Someone with the link guesses the code | Five wrong codes lock that account out of the class for an hour; many wrong codes from anywhere warn the mentor                                                                   |
| Somebody steals the database           | Only hashes of the link and the code are in it. The code's hash also needs a secret key kept outside the tables, because 8 characters alone could be worked out from a plain hash |
| A student passes both on               | The mentor approves each person, sees the name, and can replace the link and code in two clicks                                                                                   |
| An old invite is found                 | It ends after the days the mentor chose                                                                                                                                           |
| Two students take the last place       | One database function checks the link, code, end date, student limit and approval in a single step                                                                                |

No system can promise that nobody will ever get in. This makes guessing hopeless
and a leak quick to undo.

## The price of hashing

A hash can't be turned back, so Jaguar can't show a saved link or code again.
**Recommended:** the link and code stay on the device where the mentor made them, and are
never copied to the cloud. On another device the class shows "Make a new link and
code" instead.

**Must change when this is built:** today both are saved inside the class, and
classes are copied to the mentor's private cloud save as they are. That is
harmless while nobody can join, but it would defeat the hashing. They move to
their own key, listed in `DEVICE_KEYS`.

## What goes into the database

Every table has row-level security; all joining goes through functions, never straight into a table.

- `classes`: the settings, the mentor, and the two hashes. Only the mentor reads the whole row.
- `class_members`: student, class, and waiting, in, refused or left.
- `class_assignments`: each with its own copy of the rules.
- `class_trades`: trades made for an assignment, with the strategy. Written by the server from trades it
  recorded itself, so a student can't send made-up numbers. The mentor reads
  their class's trades and nothing else of the student's.
- `class_join_tries`: wrong codes, to count guesses. Cleared after a day.

**Chart assignments.** The server gives a student only the candles up to the
moment, then one more each time they press Next candle, and records where they
entered. The candles still to come, other students' answers, and the market's name if
the mentor hid it, stay on the server until that student has answered. Keeping
copies of candles and showing them to others needs the price supplier's permission before
Jaguar takes payments (IDEAS.md 11j).

The text and number checks in `features/classes` are repeated by the database.

## Before it goes live

Tests with separate accounts: a stranger, a student waiting, one refused, one
who left, and another mentor must all read nothing. Then `CLASSES_READY` can be
switched on.
