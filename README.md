<div align="center">

# JAGUAR

### Wait like a jaguar. Trade like one.

**The disciplined trading platform.** Paper trade with real market data, let guardrails stop your worst habits before they cost you, journal every trade, and earn your _Trading License_ before you risk real money.

`Forex` · `Crypto` · `Stocks`

</div>

---

## Screenshots

<p align="center">
  <img src="docs/screenshots/home-hero.webp" alt="Jaguar homepage: Become the trader you know you can be" width="100%">
</p>

|                                                                                                                                                     |                                                                                                                                                 |
| --------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| <img src="docs/screenshots/trade-guardrails.webp" alt="Trade screen in dark mode: plan checklist and trading locked after the daily max of trades"> | <img src="docs/screenshots/trade-hunt.webp" alt="Trade screen in light mode: Hunt spots a setup you saved playing out again">                   |
| **Guardrails that work.** Your plan's checklist beside the chart, and trading locks after your daily max.                                           | **Hunt.** Save a setup once; Jaguar tells you when the chart repeats it.                                                                        |
| <img src="docs/screenshots/breakeven.webp" alt="Move stop loss to breakeven, explained in plain English before it happens">                         | <img src="docs/screenshots/home-why-light.webp" alt="Why traders choose Jaguar: made for real people, guardrails, a journal that fills itself"> |
| **Plain English everywhere.** Every action says what it does before you do it.                                                                      | **Light and dark.** Every screen works in both.                                                                                                 |

<p align="center">
  <img src="docs/screenshots/home-why-dark.webp" alt="Why traders choose Jaguar, dark mode" width="100%">
</p>

---

## Why Jaguar?

Most trading tools show you your mistakes **after** they happen. Jaguar is built around one idea: a jaguar doesn't chase. It waits, stalks, and strikes once, at the right moment. Jaguar helps traders do the same.

| Feature                | What it does                                                            | Status                            |
| ---------------------- | ----------------------------------------------------------------------- | --------------------------------- |
| 📈 **Live markets**    | Real-time prices and charts across crypto, forex and stocks             | 🟢 Built (stocks next)            |
| 🧪 **Paper trading**   | Trade with fake money and real prices, so you learn without risk        | 🟢 Built                          |
| 🛡️ **Guardrails**      | Daily loss limits, max trades and session hours, enforced automatically | 🟢 Built                          |
| 📓 **Journal**         | Every trade logged with notes, emotions and screenshots                 | 🟢 Built                          |
| 📊 **Performance**     | Win rate, P&L, equity curve and calendar heatmap                        | 🟢 Built                          |
| 🎓 **Trading License** | Live trading unlocks only after you prove consistency on paper          | ⚪ Planned                        |
| 🌡️ **Tilt Meter**      | Detects emotional trading from your behaviour, not self-reporting       | ⚪ Planned                        |
| ⏪ **What If Replay**  | Replays your trades _as if_ you had followed your rules                 | ⚪ Planned                        |
| 🏆 **Prop Challenge**  | Practise a prop firm's exact rules before paying for the real challenge | 🟢 Built (Equity Edge; FTMO next) |
| 🔁 **Backtester**      | Test a strategy on historical data                                      | 🟢 Built                          |

> **Jaguar is software, not a broker.** Your funds always stay with your licensed broker. Jaguar never holds money and never gives financial advice.

---

## Tech stack

| Layer       | Choice                                        | Why                                                  |
| ----------- | --------------------------------------------- | ---------------------------------------------------- |
| Framework   | [Next.js 16](https://nextjs.org) (App Router) | Server Components, streaming, Partial Prerendering   |
| UI          | React 19 + TypeScript (strict)                | Type safety across the whole app                     |
| Styling     | Tailwind CSS v4                               | Design tokens in CSS, no runtime cost                |
| Fonts       | Geist + Geist Mono via `next/font`            | Self-hosted; tabular digits keep prices from jumping |
| Market data | Binance public API + WebSocket                | Free, real-time, no API key (crypto first)           |
| Quality     | ESLint, Prettier, `tsc`                       | Consistent, reviewable code                          |

---

## Getting started

**Requirements:** Node.js 20+ and npm.

```bash
git clone https://github.com/caleboss20/JAGUARFX.git
cd JAGUARFX
npm install
npm run dev
```

Then open **http://localhost:3000**.

> 💡 **Windows tip:** keep the project _outside_ OneDrive (e.g. `C:\dev\jaguar`). OneDrive tries to sync `node_modules` and makes installs and builds very slow.

### Scripts

| Command             | What it does                                                 |
| ------------------- | ------------------------------------------------------------ |
| `npm run dev`       | Start the dev server with hot reload                         |
| `npm run build`     | Production build (also validates caching/rendering rules)    |
| `npm start`         | Run the production build                                     |
| `npm run lint`      | ESLint                                                       |
| `npm run typecheck` | Generate route types, then run the TypeScript compiler       |
| `npm run format`    | Format all files with Prettier (also sorts Tailwind classes) |

**Before every commit:** `npm run lint && npm run typecheck && npm run build`

---

## Project structure

```text
src/
├── app/                          # Routes only (thin: compose features, no business logic)
│   ├── layout.tsx                # Root <html> shell: fonts, metadata, global CSS
│   ├── globals.css               # Design tokens (colors, fonts, radii) + Tailwind
│   ├── not-found.tsx             # 404 page
│   ├── (marketing)/              # Public site. "(...)" = route group, not in the URL
│   │   ├── layout.tsx            #   navbar layout
│   │   └── page.tsx              #   "/" homepage
│   └── (platform)/               # The trading app
│       ├── layout.tsx            #   sidebar layout
│       ├── dashboard/page.tsx    #   "/dashboard"
│       ├── trade/page.tsx        #   "/trade"
│       ├── journal/page.tsx      #   "/journal"
│       └── performance/page.tsx  #   "/performance"
│
├── features/                     # One folder per product feature (the real code lives here)
│   └── market/
│       ├── api.ts                # Server-only data fetching (cached)
│       ├── symbols.ts            # Shared constants (safe for server + client)
│       ├── types.ts              # Our own data types (never raw API shapes)
│       └── components/
│           ├── market-ticker.tsx # Server Component: fetches initial prices
│           └── live-ticker.tsx   # Client Component: live WebSocket updates
│
├── components/                   # Shared, feature-agnostic UI
│   ├── ui/                       # Primitives: Button, ...
│   └── layout/                   # Logo, SiteHeader, SidebarNav, PageHeader
│
├── config/site.ts                # Brand copy + navigation (single source of truth)
└── lib/                          # Small pure helpers: cn(), formatPrice(), ...
```

**Where does new code go?**

- A new page → `src/app/...`, kept thin: it imports from `features/`.
- Anything specific to one feature (journal, guardrails, license...) → `src/features/<feature>/`.
- A UI piece used by several features → `src/components/`.

---

## Architecture & conventions

### 1. Server first, client only where needed

Every component is a **Server Component** by default. It renders on the server and ships **no JavaScript**. Add `"use client"` only to the small leaf components that need state, effects, browser APIs or event handlers.

```text
MarketTicker (server)  ──fetches prices──▶  LiveTicker (client)
   cached, prerendered                       opens WebSocket, updates live
```

This "server first, then live" pattern means users see real prices **instantly** (in the HTML), and they keep updating in real time once the page loads.

### 2. Caching (Next.js 16 Cache Components)

This project uses `cacheComponents: true`. That means:

- Data shared by everyone → cache it: `'use cache'` + `cacheLife('minutes' | 'hours' | ...)`.
- Data that must be fresh per request, or that reads cookies/headers → wrap it in `<Suspense>`.
- `next build` **fails** if a component does uncached async work outside `<Suspense>`. That's a feature: it keeps every page fast.

### 3. Secrets never reach the browser

Files that talk to external APIs start with `import "server-only"`. If a Client Component ever imports them, the build fails. Broker API keys will live in `.env.local` (never committed) and be read only on the server.

### 4. Normalise external data

Each data provider (Binance, OANDA, Alpaca...) is converted into **our own types** in `features/<x>/types.ts`. Components never depend on a provider's response format, so adding a market never touches the UI.

### 5. Design tokens only

Use token classes (`bg-surface`, `text-muted`, `text-brand`, `text-profit`, `text-loss`), never raw hex values. All tokens live in `src/app/globals.css`.

| Token             | Use for                                                         |
| ----------------- | --------------------------------------------------------------- |
| `brand` (amber)   | Primary CTA, active states. **Sparingly**: about one per screen |
| `profit` / `loss` | **Only** P&L and price direction. Never decoration              |
| `.tabular`        | Every number that updates (fixed-width digits, same font)       |

### 6. Mobile-first, always

Traders check positions on their phones, so every screen is designed for a **375px phone first**, then enhanced for larger screens.

- Write base classes for mobile, then add `sm:` / `md:` / `lg:` for bigger screens (e.g. `text-3xl md:text-6xl`). Never the other way around.
- Breakpoints: **phone** < 768px · **tablet** `md` ≥ 768px · **desktop** `lg` ≥ 1024px.
- Navigation: phones get a bottom tab bar (platform) or hamburger menu (marketing). Tablets and desktops get the sidebar or inline links.
- Touch targets are at least **44px** tall. No horizontal page scrolling. Wide content (tables, charts) scrolls inside its own container.
- Fixed bars respect the iPhone notch and home bar via `env(safe-area-inset-*)`.
- **Definition of done:** every feature is checked at 375px, 768px and 1280px.

---

## Roadmap

- [x] Project setup: Next.js 16, Tailwind v4, design tokens, layouts
- [x] Live crypto ticker (server-rendered and then streamed live)
- [ ] Homepage design
- [ ] Charts (TradingView Lightweight Charts)
- [ ] Journal + performance stats
- [ ] Paper trading engine + guardrails
- [ ] Authentication + database
- [ ] Trading License, Tilt Meter, What If Replay, Prop Challenge
- [ ] Broker connections (paper first): Binance testnet, Alpaca, OANDA, cTrader / TradeLocker
- [ ] AI trading coach

---

## Credits

- Homepage font: [Nacelle](https://dotcolon.net/fonts/nacelle/) by **Sora Sagano**, [SIL Open Font License 1.1](src/assets/fonts/nacelle/OFL.txt).
- Homepage pictures (public/home): screenshots of Jaguar itself, with a sample paper account on real past prices.
- Homepage photo (public/home/trader.webp): [Gustavo Rangel on Pexels](https://www.pexels.com/photo/a-man-in-black-crew-neck-t-shirt-holding-a-smartphone-13235444/) ([Pexels license](https://www.pexels.com/license/): free for commercial use, edits allowed). Cropped, the logo on the phone covered, and the studio background faded to black.
- 3D objects (public/home/3d): rendered for Jaguar in three.js, original work.
- Market data: [Binance public market data](https://data-api.binance.vision) (crypto, gold via PAXG) and [Kraken](https://docs.kraken.com/api/) (forex).

---

## Disclaimer

Jaguar is an educational and analytical tool. Nothing in this app is financial advice. Trading involves significant risk of loss.
