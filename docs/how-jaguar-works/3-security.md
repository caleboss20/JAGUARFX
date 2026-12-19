# Part 3. Security: how Jaguar is protected

The detailed register (every finding, severity and status) is
`docs/SECURITY.md`. This part explains the protections in plain words.

## Who can read what

- **Your saved data:** the database checks, on every read and write, that the
  row belongs to the signed-in person (row-level security). Someone not
  signed in gets "permission denied". Tested live on 12 Dec 2026.
- **The minute watcher** reads accounts only through two guarded database
  functions that demand a 64-character secret, kept in a private part of the
  database and in Vercel. It treats what it reads as untrusted, since anyone
  can edit their own saved account (18 Dec 2026, `trade/watch-fetch-plan.ts`):
  it only fetches markets on Jaguar's own list, gives each account candles
  sized for its own gap (so one account can't make everyone's stops be checked
  on hourly candles), skips an account holding over 500 open trades and orders,
  and gives up on a slow price page after 10 seconds.
- **Secrets never reach the browser.** The website contains only the public
  Supabase address and key, which are public by design. The master key
  (service role) is used nowhere in the app.
- **Profile pictures:** each loads by its own address, but nobody can list
  the folder (fixed 12 Dec 2026).
- **Storage caps:** one account can save at most 500 items of 5 MB each, so
  nobody can fill the database (12 Dec 2026).

## Rules every page follows (security headers)

Set in `src/config/security-headers.ts` and sent with every page:

- **Content security policy:** a guest list. Scripts load only from Jaguar;
  data goes only to Jaguar, Supabase, Binance and Kraken. An injected script
  can't load code from elsewhere or send your data out.
- **No framing:** another site can't show Jaguar inside itself to trick your
  clicks.
- **HTTPS only, no file-type guessing, and the camera, location and payment
  features switched off.**

## Downloaded files can't run anything

A spreadsheet treats a cell starting with `=`, `+`, `-` or `@` as a formula,
so a trade note like `=HYPERLINK(...)` could run when someone opens the file
(CSV injection). Jaguar's Excel files store text as text, never as formulas,
and its CSV files put an apostrophe before such text. Word and PDF exports
escape every value.

## A backup file is outside data

A file someone restores could come from anywhere, so it is checked before
anything is written (`backup/backup.ts`): Jaguar's format and version, a size
cap, and only Jaguar's own item names (letters, digits, `-_:.`). Device items,
other accounts' saved data and anything unknown are left out. A restore never
deletes, and it undoes itself if the browser runs out of space. The file holds
your trading data, never your password or sign-in.

## Rate limits

Our public routes count requests per address and refuse floods with "too
many requests" (`src/lib/rate-limit.ts`): newsletter 5 an hour, forex
candles 120 a minute, news pictures 300 a minute, record checks 6 an hour,
blocked-code reports 30 a minute.

Each Vercel server counts on its own, so this is a first guard. **For a hard
limit, the founder sets Vercel Firewall rules:**

1. Vercel, the Jaguar project, **Firewall**, **Configure**, **New Rule**.
2. Name it "API rate limit". If **Request Path** starts with `/api/`, but
   NOT `/api/watch` (Supabase calls it every minute),
3. then **Rate Limit**: fixed window, 60 seconds, 300 requests, keyed by
   **IP address**, action **Too Many Requests (429)**.
4. A second rule for sign-up and login pages: path starts with `/signup` or
   `/login`, 20 requests a minute per IP.
5. **Save**, then **Review changes** and **Publish**.

(The free plan includes a limited number of rate-limit rules; check the
Firewall page for your plan's limit.)

## Alerts: being told about an attack (added 12 Dec 2026)

`features/security/security-events.ts` writes every security event to
Vercel's logs as a line starting `[security]` (Vercel, the project, **Logs**,
search `[security]`). Addresses are shortened, and no tokens or user data are
logged.

When events pile up, the founder's devices get a push alert, at most once an
hour per kind:

| Event                                                                              | Alert when                                    |
| ---------------------------------------------------------------------------------- | --------------------------------------------- |
| Someone floods a route (over a rate limit)                                         | 40 in 10 minutes                              |
| Someone calls the minute watcher with a wrong secret                               | 3 in 10 minutes                               |
| Pages block unexpected code (the browser reports it to `/api/security/csp-report`) | 10 in 10 minutes (browser extensions ignored) |
| A record fails the referee                                                         | logged only                                   |
| A saved account holds more open trades than anyone could (the watcher skips it)    | the first one                                 |

**To switch alerts on:** open `/settings/owner-alerts` on your phone or
laptop, press "Connect this device", copy the text, and add it in Vercel as
the environment variable `SECURITY_ALERT_DEVICES` (Production), then
redeploy. It needs the VAPID keys set in Vercel too.

## The referee

Explained in Part 2. In short: the server re-checks trades against real
market prices, so a record edited by hand is caught before anything others
trust relies on it.

The server also keeps its own record of every trade it sees open and close (`trade_checks`, 18 Dec 2026), so a trade can't be typed in after the move. You can read your own rows. Nobody can write any from the app: there's no permission to, and the one function that writes answers only to the minute watcher's secret and never changes a verdict.

## Still open (as of 12 Dec 2026)

- **Supabase dashboard:** password minimum 8 with letters and digits, and
  "Confirm email" once Jaguar's own sign-up email sender works.
- **The server's trade record** (18 Dec 2026) proves trades from the day it's
  switched on, not older ones, and leaves up to 3 minutes of hindsight. Cross
  pairs (GBP/JPY) have their prices checked but not their dollar result.
- **Cross-user tests while signed in** (two test accounts, Supabase local).
- **A licensed price feed** before payments.

## Classes: what strangers can read and who gets in (18 Dec 2026)

The second database change (assignments, trades, photos) is explained in
`docs/CLASS_TRADES_PLAN.md`. It was applied on 18 Dec 2026.

Students read a class's name, the mentor's name and the description before they
know the mentor, so those are treated as untrusted text:

- They are shown as text, never as HTML.
- Web addresses are refused, so a class page can't send newcomers to a scam.
- Hidden characters that make one name look like another are removed. Every
  language still works.

Who gets in: the mentor approves each student unless they choose otherwise, a
class has a most number of students, and an invite ends (30 days unless
changed) and can be replaced. It has two parts, sent separately: a link with 32
random letters and digits, and a code. The database makes both from its secure
random source and keeps only hashes, so it can't show them again. They stay on
the mentor's device: the cloud save and the backup file leave them out. The whole
plan is in `docs/CLASS_JOINING_PLAN.md`.

Questions, level names and students' written answers are treated the same way. A
saved chart is checked candle by candle before it is drawn; a damaged one is left out.

**For joining, the database does all of these checks itself:** the text and
numbers, the student limit, the end date, approval, and a limit on guessing codes.
The browser's checks only help honest people sooner. A link shows nothing until
you sign in, opening one never joins anything, and the join page stays out of
search engines and doesn't pass its address on to other sites.

**What a mentor sees while a student trades** is the same list as after it: only trades
made for their class, from the moment they open. A mentor never sees the student's
own accounts, their balance or their profit in money. The trade's page shows prices, % and R only. The student's page says so. Whether a mentor may
watch a trade while it runs is the student's choice for each class (`live-choice.ts`): a trade kept back isn't sent at
all until it closes, so nothing on the mentor's side could reveal it. A damaged choice counts as "not live".

## Before any AI feature

The key stays on the server, with a spending limit; outside text (news,
exchange data, notes) is passed to the AI as data, never as instructions; and
the AI gets no tool that can change a user's data without them.

## The Vela and outside-data audit (built, 12 Dec 2026)

Everything that comes from outside (prices, news titles, imported files, the
chart library itself) was traced to where it enters. Symbol names never come
from an exchange, news is shown as plain text, and Vela has no `eval` and
makes no network calls in the parts we use; a test now checks that on every
run, so an upgrade can't quietly change it.

The one real gap, live prices not checked before stops and targets fill, is
closed by the **price guard** (`market/price-guard.ts`): a price must be a
positive number, not an impossible jump from the last good one (20% crypto,
5% forex), and a market's first price needs a second one that agrees. A real
gap is accepted once 3 prices agree. It guards the live feeds, the chart, the
catch-up and the server watcher. Details: `docs/VELA_AND_INJECTION_AUDIT.md`.

## The challenge safety stop (18 Dec 2026)

No new data, route or permission. The two percentages are checked twice, in
the form and again in the engine (a number above 0 and below the firm's
limit), so a hand-edited value can't make the stop looser than the firm. The
server's minute watcher only reads them to hold an order; it never changes them.
