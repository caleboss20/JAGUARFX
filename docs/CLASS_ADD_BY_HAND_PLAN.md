# Adding a student by hand: the third database change

**Status, 18 Dec 2026: written and checked, NOT applied.** It waits for the founder's yes. The file is
`supabase/drafts/class_add_by_hand.sql`; the drafts folder is never sent to Supabase.

## What it is for

A way in when the link or code fails, or when a mentor simply prefers to add people. The link and code stay as
they are.

1. The mentor types the student's email on the class page.
2. The student signs in to Jaguar with that email, now or after making an account, and sees
   "Your mentor added you to London class", with Join and No, thank you.
3. Join puts them in at once: no link, no code, no waiting. They choose the name the class sees.

Jaguar sends no email. The mentor tells the student themself, so nobody can use Jaguar to send mail to strangers.

## The choices behind it

| Danger                                               | Protection                                                                                                                              |
| ---------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| A mentor types emails to find out who uses Jaguar    | The answer is the same for every email. Someone who says no still shows as "not joined yet"                                             |
| Someone signs up with another person's email         | Only an email that was confirmed counts. **Needs "Confirm email" switched on in Supabase** (S9), or every new email counts as confirmed |
| A person is put in a class they didn't want          | Nobody is in until they press Join. A no stands until the place ends, even if the mentor adds them again                                |
| A mentor bothers hundreds of people                  | At most 100 places open in a class, and 100 a day for a mentor over all classes; deleting a class doesn't start the count again         |
| Emails of people who never asked to be here are kept | A place ends after 14 days. The email is deleted on joining, with the class, or the next time any mentor adds somebody                  |
| The mentor links an email to a student               | They typed it themself, so they can guess who joined. Jaguar never shows an email beside a student                                      |
| The class is over its size                           | Counted again at the moment of joining, with the class held still                                                                       |

## What changes in the database

Two new tables nobody can read from the app (`private.class_added`, `private.class_adds`) and six functions for people
who are signed in: `class_add`, `class_added_list`, `class_add_undo` for the mentor; `class_places`,
`class_take_place`, `class_refuse_place` for the student. No existing table, function or row changes.

## How it was checked

`node supabase/check_class_add.mjs <folder with PGlite>`: 85 checks in memory, all passed the first time. So twelve faults
were put in on purpose, one at a time, and all twelve were caught:

| Fault put in                              | Checks that failed |
| ----------------------------------------- | ------------------ |
| An email that was never confirmed counts  | 5                  |
| Anyone can add to any class               | 5                  |
| Anyone can read the emails a mentor typed | 3                  |
| Anyone can take a place back              | 3                  |
| A "no" is forgotten when added again      | 1                  |
| The mentor can see that someone said no   | 1                  |
| Places never end                          | 8                  |
| Old emails are kept                       | 1                  |
| No limit to the class size                | 3                  |
| No limit for a day                        | 2                  |
| People who aren't signed in can call it   | 2                  |
| The email is kept after joining           | 1                  |

**Not checked:** two people at the very same moment, and real accounts.

## After a yes

1. Switch on "Confirm email" in Supabase (the founder), or check that it is on.
2. Move the file to `supabase/migrations`, apply it, and read the permissions back from the real database.
3. Build the screens: an "Add a student" box beside the link and code, and the card on the student's Class page.
