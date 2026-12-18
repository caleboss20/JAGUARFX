# Jaguar security

Plain-English explanation: `docs/how-jaguar-works/3-security.md`. This file is the register.

What protects Jaguar, what was found, and what is still open. Every finding
here was checked against the real code or the live service, never assumed.
Update the status when something changes.

## How Jaguar is built (what there is to protect)

- **The browser holds the app's data.** Trades, journal, notes and plans live in
  the browser (`localStorage`, `jaguar-*` keys). Signed-in users' copies go to
  one Supabase table, `user_data` (one row per key), through
  `features/cloud/cloud-sync.ts`.
- **Supabase Auth** for accounts (email and password). Tokens are kept by
  `supabase-js` in the browser.
- **Row-level security** limits every row of `user_data` to its owner
  (`supabase/migrations/20261205100000_cloud_save.sql`).
- **The minute watcher** (`/api/watch`, called by Supabase pg_cron) reads and
  writes accounts only through two `security definer` functions that check a
  64-character secret held in a private schema. The service role key is not
  used anywhere in the app.
- **Our own API routes** (`src/app/api`): market data, news, the newsletter and
  the watcher. No route trusts the browser with anything secret.

## Findings register

Status: Fixed, Needs the founder, Open, or Accepted.

| ID  | Finding                                                                                                                                                                    | Severity                                                                                                                                             | Status                                                                                                                                                                                                                                                                                                                                                                                                                               |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| S1  | No content security policy or security headers: an injected script could load code from anywhere and send data anywhere; Jaguar could be framed for clickjacking           | Medium                                                                                                                                               | **Fixed 12 Dec 2026**: `src/config/security-headers.ts` (CSP listing only Supabase, Binance and Kraken; no framing; nosniff; HSTS; referrer and permissions policies). Checked in a real browser: an unlisted site is blocked, prices still load                                                                                                                                                                                     |
| S2  | The news picture pass-through followed redirects and would serve any `image/*` type, including SVG (which can hold a script) from Jaguar's own address                     | Medium                                                                                                                                               | **Fixed 12 Dec 2026**: no redirects, plain picture types only, 5 MB cap, `nosniff` and a sandboxing CSP on the answer                                                                                                                                                                                                                                                                                                                |
| S3  | Note "Download PDF" wrote the saved note HTML into a same-site frame where scripts could run                                                                               | Low (the note is your own data)                                                                                                                      | **Fixed 12 Dec 2026**: the print frame is sandboxed with scripts off                                                                                                                                                                                                                                                                                                                                                                 |
| S4  | No rate limits on public routes: newsletter sign-ups could be flooded, price routes used to burn our providers' limits                                                     | Medium                                                                                                                                               | **Fixed 12 Dec 2026** (first guard): `src/lib/rate-limit.ts` on the newsletter (5 an hour), forex candles (120 a minute) and news pictures (300 a minute), per address and per server instance. For a hard limit, add Vercel Firewall rate-limit rules                                                                                                                                                                               |
| S5  | The test tool (Vitest 3) had 2 critical and 1 moderate known holes (development only, never shipped)                                                                       | Low for users                                                                                                                                        | **Fixed 12 Dec 2026**: Vitest 4.1.12, pinned. `npm audit`: 0                                                                                                                                                                                                                                                                                                                                                                         |
| S6  | Anyone can **list** the profile-picture bucket, which shows every account's ID (a public bucket serves files by address without a list policy)                             | Low                                                                                                                                                  | **Fixed 12 Dec 2026** (approved by the founder): migration `20261212150000_security_hardening.sql`; listing as a stranger now returns nothing, and profile pictures still load                                                                                                                                                                                                                                                       |
| S7  | One account can store unlimited data in `user_data` (row size and row count), so someone could fill the database                                                           | Medium                                                                                                                                               | **Fixed 12 Dec 2026** (approved by the founder): the same migration caps a value at 5 MB, a key at 200 characters, and 500 rows an account; rows saved before are untouched                                                                                                                                                                                                                                                          |
| S8  | The Supabase server accepts 6-character passwords; the app asks for 8 with a letter and a number, but a direct API call skips the app                                      | Medium                                                                                                                                               | **Needs the founder**: Supabase dashboard > Authentication > Providers > Email: minimum length 8, require letters and digits                                                                                                                                                                                                                                                                                                         |
| S9  | Email confirmation is off (`mailer_autoconfirm: true`): anyone can sign up with someone else's email                                                                       | Medium                                                                                                                                               | **Needs the founder**: turn on "Confirm email" once Jaguar's own sign-up email sender works (build list 11a)                                                                                                                                                                                                                                                                                                                         |
| S10 | **Trading numbers are only as honest as the browser.** Balances, trades and challenge results are worked out in the browser and saved as sent; a person can edit their own | Low today (paper money, only fools yourself). **Critical** before anything other people trust: leaderboards, the Apex certificate, rewards, payments | **Partly fixed 12 Dec 2026**: the referee (`features/security/trade-referee.ts`, `/api/verify`) checks an account's cloud copy against real minute prices, each result against its prices, and the balance against the trades; traders run it from Settings > Check my record. Still open before leaderboards: check each trade on the server as it closes and keep the verdict, since providers keep minute prices only for a while |
| S11 | Saved data put away at sign-out (`jaguar-vault:*`) stays in that browser                                                                                                   | Low (a shared computer)                                                                                                                              | **Accepted for now**: deleting it would risk losing data that hasn't reached the cloud. Revisit with "sign out and remove from this device"                                                                                                                                                                                                                                                                                          |
| S12 | `script-src` allows inline scripts (Next.js puts page data in inline scripts)                                                                                              | Low                                                                                                                                                  | **Accepted**: the strict version (a nonce per request) would make every page render on the server, against the cached pages this app is built on. Outside scripts and outside connections are still blocked                                                                                                                                                                                                                          |
| S13 | No security monitoring: an attack would go unnoticed                                                                                                                       | Medium                                                                                                                                               | **Fixed 12 Dec 2026**: `features/security/security-events.ts` logs every event as `[security]` in Vercel's logs and pushes an alert to the founder's devices when rate-limit hits, wrong watcher secrets or blocked-code reports pile up (`SECURITY_ALERT_DEVICES`, set from /settings/owner-alerts). Needs the VAPID keys in Vercel                                                                                                 |
| S14 | Rate limits count per server instance, so a spread-out flood gets through                                                                                                  | Medium                                                                                                                                               | **Needs the founder**: Vercel Firewall rate-limit rules, steps in `docs/how-jaguar-works/3-security.md`                                                                                                                                                                                                                                                                                                                              |

## Checked and sound

- **Row-level security, tested live:** someone not signed in is refused reading
  and writing `user_data`; the private schema isn't reachable; the watcher
  functions refuse a wrong secret.
- **Secrets:** no secret is in the browser bundle or in git history;
  `.env.local` was never committed; the service role key isn't used.
- **XSS:** the app has no unsafe HTML apart from its own theme script; notes go
  through TipTap's schema; news links must be `https://`.
- **Open redirects:** `?next=` after login allows only pages on Jaguar
  (`safeNext`, tested).
- **SSRF:** push alerts go only to known push services (`PUSH_HOSTS`); the
  watcher only calls Binance with encoded parameters; the picture route has a
  host list.
- **Sign-out** ends the session everywhere (supabase-js default scope).
- **CSRF:** API routes use no cookies, and Supabase calls carry the token in a
  header, so another site can't make a signed-in request for you.
- **Market symbols** are a fixed list (`symbols.ts`); Jaguar uses no Coinbase
  or Hyperliquid data.

**Fixed 12 Dec 2026:** live prices from Binance and Kraken (and catch-up and
server-watcher candles) reached the paper engine without a check that they are
positive and sensible, so a broken message could fill stops at a wrong price.
A price guard now sits in front of every copy of the trade rules, and a test
fails if a Vela upgrade adds a network call or a way to run text as code.
Details: `docs/VELA_AND_INJECTION_AUDIT.md`.

**Added 12 Dec 2026, the order book (DOM):** a new live feed from Binance
(`<symbol>@depth20@100ms`), approved by the founder. It uses the same host the
content security policy already allows (`wss://data-stream.binance.vision`), so
no new host was opened. Every message goes through `readMessage` (size limit,
never throws) and `readDepth` (each level a real positive number, in order, best
bid below best ask, or the message is dropped). The book only ever fills the
order form for you to check; it can't place an order or move a stop, and it
never reaches the paper engine's prices.

## Not yet verified

- Cross-user access while signed in (user A asking for user B's rows). Needs two
  test accounts, best done with Supabase's local stack and pgTAP tests.
- Vercel project settings (preview deployments, environment scopes).
- Supabase dashboard settings beyond what the public settings endpoint shows.

## Before Jaguar takes payments or adds AI

- The challenge safety stop (18 Dec 2026) adds no new data or route: its
  numbers are checked twice (the form, then the engine: a number above 0 and
  below the firm's limit), and the server only reads them to hold an order.
- S10 (the server as referee for numbers others trust).
- A licensed price feed (IDEAS.md 11j: Yahoo is unofficial).
- Any AI feature: the key on the server only, a spending limit, outside text
  (news, exchange data, notes) passed as data and never as instructions, and no
  tool that can change a user's data without them.
