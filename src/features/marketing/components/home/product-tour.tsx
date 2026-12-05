"use client";
/**
 * "Explore the platform": tabs along the top, a real screenshot below. The
 * tabs advance on their own every few seconds (a thin bar fills under the
 * active one, EquityEdge-style); clicking a tab picks it and stops the
 * auto-play. Auto-play is off for people who prefer reduced motion.
 */
import { useEffect, useState } from "react";
import {
  BarChart3,
  Bot,
  Landmark,
  LayoutDashboard,
  BookOpenCheck,
  CandlestickChart,
  Eye,
  FlaskConical,
  Newspaper,
  NotebookPen,
  Target,
} from "lucide-react";
import { Container } from "@/components/layout/container";
import { cn } from "@/lib/utils";
import { SectionHeading, Screenshot } from "./parts";

const TABS = [
  {
    icon: LayoutDashboard,
    title: "Dashboard",
    text: "Your balance in dollars and your own currency, what needs your attention today, your streak, your guardrails and how you really trade.",
    src: "/home/app/dashboard.webp",
    alt: "The Dashboard: balance, results for the last 30 days, what needs your attention and open trades",
  },
  {
    icon: CandlestickChart,
    title: "Trade",
    text: "Live charts, real bid and ask prices, and an order ticket that sizes every trade from your risk.",
    src: "/home/app/trade.webp",
    alt: "The Trade screen with a live chart, indicators and the order ticket",
  },
  {
    icon: FlaskConical,
    title: "Backtesting",
    text: "Replay months of past charts candle by candle, practise your strategy, and see if it really works before you trust it.",
    src: "/home/app/backtest.webp",
    alt: "A backtest replaying a past Bitcoin chart with practice trades and the order panel",
  },
  {
    icon: Bot,
    title: "Auto backtest",
    text: "Describe a strategy with simple rules, no code. Jaguar tests it on years of real candles in seconds, fees included, and shows you the full report.",
    src: "/home/app/autotest.webp",
    alt: "The automatic backtester: a Supertrend strategy on gold with its results, balance curve and key figures",
  },
  {
    icon: Eye,
    title: "Hunt",
    text: "Remember your setups with one right-click. Jaguar tells you when one plays out again, and warns you when the chart looks like a trade you lost.",
    src: "/home/app/hunt.webp",
    alt: "The Hunt page: a setup spotted again, with the past moment and the chart now side by side, and a missed win of +2R",
  },
  {
    icon: Target,
    title: "Strategy",
    text: "Write your plan once. Its checklist sits next to the chart on every trade.",
    src: "/home/app/strategy.webp",
    alt: "The Strategy page with a trading plan and ready-made plans",
  },
  {
    icon: NotebookPen,
    title: "Journal",
    text: "Every closed trade lands in your journal on its own: a calendar of wins and losses.",
    src: "/home/app/journal.webp",
    alt: "The Journal calendar with each day's profit or loss",
  },
  {
    icon: BookOpenCheck,
    title: "Trade review",
    text: "Replay any trade on its chart and see how it played out, in R and in plain words.",
    src: "/home/app/review.webp",
    alt: "A trade review page with the trade replayed on its chart",
  },
  {
    icon: BarChart3,
    title: "Reports",
    text: "Where your money comes from and where it goes: your best hours and markets, how far each trade went for and against you, and what each mistake costs you.",
    src: "/home/app/reports.webp",
    alt: "The Reports page: your edge and your leak, win rate, profit factor, drawdown and the result curve",
  },
  {
    icon: Landmark,
    title: "Broker journal",
    text: "Trade at a broker? Bring your MetaTrader, cTrader or TradingView history in. Every real trade journaled, replayed and analysed, apart from your practice.",
    src: "/home/app/broker.webp",
    alt: "The Broker journal overview: balance, curve, edge and leak, and the latest imported trades",
  },
  {
    icon: Newspaper,
    title: "News",
    text: "The economic calendar and the headlines moving your markets, before they move your trade.",
    src: "/home/app/news.webp",
    alt: "The News page showing this week's economic calendar",
  },
] as const;

const STEP_MS = 6000;

export function ProductTour() {
  const [active, setActive] = useState(0);
  const [auto, setAuto] = useState(true);

  useEffect(() => {
    if (!auto || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = window.setTimeout(() => setActive((i) => (i + 1) % TABS.length), STEP_MS);
    return () => window.clearTimeout(t);
  }, [active, auto]);

  const tab = TABS[active];

  return (
    <section id="platform" className="scroll-mt-24 py-28 md:py-40">
      <Container>
        <SectionHeading intro="Everything a trader uses every day, in one place. These are real screens, not drawings.">
          <span className="dim">Explore</span> the platform
        </SectionHeading>

        <div
          role="tablist"
          aria-label="Platform screens"
          className="border-foreground/[0.06] bg-surface mx-auto mt-14 grid max-w-6xl grid-cols-2 gap-1.5 rounded-3xl border p-1.5 sm:grid-cols-5"
        >
          {TABS.map((t, i) => {
            const on = i === active;
            return (
              <button
                key={t.title}
                type="button"
                role="tab"
                aria-selected={on}
                aria-controls="tour-panel"
                onClick={() => {
                  setActive(i);
                  setAuto(false);
                }}
                className={cn(
                  "relative overflow-hidden rounded-2xl px-4 py-3.5 text-left transition-colors",
                  on ? "bg-foreground/[0.07]" : "hover:bg-foreground/[0.04]",
                )}
              >
                <span className="flex items-center gap-2 text-[15px] font-semibold">
                  <t.icon className={cn("size-4", on ? "text-brand" : "text-muted")} aria-hidden />
                  {t.title}
                </span>
                {/* Progress bar while auto-playing */}
                {on && auto && (
                  <span
                    key={active}
                    aria-hidden
                    className="bg-brand absolute bottom-0 left-0 h-0.5 animate-[tour-fill_linear_forwards] motion-reduce:hidden"
                    style={{ animationDuration: `${STEP_MS}ms` }}
                  />
                )}
              </button>
            );
          })}
        </div>

        <div id="tour-panel" role="tabpanel" className="mx-auto mt-6 max-w-6xl">
          <p className="text-muted mx-auto max-w-2xl text-center text-[17px] leading-relaxed">
            {tab.text}
          </p>
          <div className="relative mt-8">
            <div
              aria-hidden
              className="bg-brand/15 absolute inset-x-[15%] top-[10%] -z-10 h-1/2 rounded-full blur-[110px]"
            />
            {/* key: remount so each screen fades in */}
            <div key={tab.src} className="animate-[tour-in_400ms_ease-out]">
              <Screenshot src={tab.src} alt={tab.alt} />
            </div>
          </div>
        </div>
      </Container>
    </section>
  );
}
