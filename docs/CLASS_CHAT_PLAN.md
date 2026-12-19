# Class chat: the plan

Asked for by the founder on 19 Dec 2026, with three pictures of chat apps: "a full messaging feature where students all in
class can see each other too and see the mentor too and chat together. Should we add student to student too? Like WhatsApp."
**Status: a plan. Nothing is built, and the database has not changed.**

## Three kinds of chat

| Chat                    | Who reads it                      | When                                    |
| ----------------------- | --------------------------------- | --------------------------------------- |
| **The class room**      | The mentor and every student      | First                                   |
| **You and your mentor** | Those two                         | Second, once the minimum age is decided |
| **Student to student**  | Those two, or a small study group | Last, recommended as below              |

**Should students write to each other privately?** Yes, but not as an open door. Scammers join trading groups, pretend to be
the mentor and write to members one by one, asking for money or a broker password. Nobody else sees it. So:

- Students already talk to each other in the class room, where the mentor can see it. That covers most of it.
- A private chat starts with a request, and opens only when the other student says yes.
- Both must be in the same class. It closes when one of them leaves.
- The mentor can switch it off for a class. It starts switched off.
- Block and report are in every chat. The mentor isn't shown private chats; a reported message goes to Jaguar.

## What it looks like

From the founder's pictures, in Jaguar's own style:

- **Left:** the class room on top, then people, with their photo, last words, time and how many are unread. Search on top.
- **Middle:** the talk. Photos beside the words, answers that quote the message they answer, the day between messages.
- **Right, and it can be hidden:** the mentor first, then students, with "Trading now" where a student allows it.
- The mentor's words stand out and always carry "Mentor", taken from the database and never from a name someone typed.
- Not copied from the pictures: lines between rows, the bolt, green as decoration, rows of icons.

What WhatsApp and Telegram can't do, and the reason to use this one:

- **Put a trade in the chat.** It shows as a small chart the others can open. Never the balance or dollars.
- **A question about a trade** stays with that trade, so the mentor answers it once and others find it.
- **Quiet hours** for the mentor, and "only the mentor writes" for a lesson.
- **Pin** a message, and **search** back for months, as posts already do.

## Rules that keep it safe

- Being in the class is checked by the database for each read and each message, never by the screen.
- New students see the room from the day they joined, and the room tells everyone who can read it.
- Words are plain text with a size limit. No web addresses at first: they are the main way scams travel.
- A limit on messages a minute and a day for each person.
- A warning beside a message that asks for money, a password or a move to another app. It warns; it doesn't delete.
- The writer can take a message back. The mentor can remove any message in the room, and mute a student.
- A removed message stays readable by Jaguar's staff for a short time when it was reported, so a scammer can't delete the proof.
- Names only: no email or phone number is ever shown to another student.

## How messages arrive

Posts and trades are asked for every 30 seconds. That is too slow for a chat.

1. **First: ask more often while the chat is open** (about every 4 seconds, only for what is new), and 30 seconds otherwise.
   Nothing new to open or secure.
2. **Then: Supabase Realtime**, which pushes each message at once, and allows "is typing". It needs its own security rules and
   its own yes from the founder. Measure the first way with a full class before deciding.

## Build order

1. The class room: write, answer, take back, unread counts, mute, remove, report, people list. One database change.
2. Put a trade or a screenshot in the chat; pin; search.
3. You and your mentor, with quiet hours.
4. Student to student, by request.
5. Realtime, voice notes, study groups.

## How it could fail

- **An empty room.** Nobody writes first. Guard: each new mentor post can be talked about in the room.
- **A noisy room** that buries the lesson. Guard: posts stay in their own library; "only the mentor writes"; mute.
- **A scam in private.** Guard: the rules above, and private chat comes last.
- **Children.** Guard: a minimum age, decided with a lawyer, before any private chat with real people.
- **Signals.** "Buy gold now" to a whole class may need a licence. Guard: question 7 in `docs/legal/BRIEF_FOR_A_LAWYER.md`.
- **Slow with a full class.** Guard: tried with 1,000 students and 100,000 messages before real ones.
- **One class reads another's room.** Guard: a check script that tries it, as for posts.

## Open questions

- The minimum age (a lawyer).
- How long messages are kept, and what happens to them when a student deletes their account.
