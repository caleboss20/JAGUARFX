"use client";
/**
 * One student's trade, on a screen of its own like the one trades are placed on:
 *
 *   ┌ ← Face Name, what they traded, result        ‹ 3 of 12 ›  hide  details ┐
 *   │ chart with its tools and timeframes (review-chart.tsx)  │ trade-details  │
 *   │ replay bar                                              │                │
 *   └ All their trades (trades-drawer.tsx) ───────────────────────────────────┘
 *
 * The top bar, the details and the trades all fold away, and stay as the mentor
 * left them. With the top bar folded, the student's name moves into the chart's own
 * bar; a click on it brings the top bar back.
 *
 * The chart is drawn from the prices the database keeps, and the candles come from
 * the market, so nothing but the trade itself is ever taken from the student. A
 * made-up trade has made-up candles, and says so. A running one follows the market.
 */
import {
  ArrowLeft,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  PanelRight,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useLocalPref } from "@/features/trade/use-local-pref";
import { cn } from "@/lib/utils";
import { Face } from "../components/face";
import { clockTime, shortDay, sinceText, tradeText } from "../components/words";
import { exampleReplay } from "../example/example-replay";
import { replayOfClassTrade, type OneTrade } from "../results/one-trade";
import { ReviewChart } from "./review-chart";
import type { Talk } from "../server/talk";
import { useTalk } from "../server/use-talk";
import { HowItStands, TradeDetails } from "./trade-details";
import type { FixRow } from "../fixes/fix";
import { TradeFixes } from "./trade-fixes";
import { TradeTalk } from "./trade-talk";
import { TradesDrawer } from "./trades-drawer";
import { useReplyPins } from "./use-reply-pins";
import { VIEW_WORDS, type Viewer } from "./viewer";

export function TradePage({
  found,
  now,
  example,
  hrefOf,
  backHref,
  viewer = "mentor",
  talk,
  fixes,
}: {
  found: OneTrade;
  now: number;
  example: boolean;
  /** The mentor about a student's trade, or the student about their own. */
  viewer?: Viewer;
  /** The class whose mentor writes about it. `sample` is for the example class. */
  talk: { classId: string; sample?: Talk };
  /** Its corrected versions: how to open one, and whether the mentor has one in the making. */
  fixes: { hrefOf: (fix: string) => string; hasDraft?: boolean; sample?: FixRow[] };
  hrefOf: (tradeId: string) => string;
  /** The student in their class. */
  backHref: string;
}) {
  const { student, trade } = found;
  // The example's candles are made once, so they don't change while the mentor looks.
  const [openedPageAt] = useState(now);
  const talking = useTalk(talk.classId, talk.sample);
  const replies = talking.talk.replies.filter((r) => r.trade === trade.id);
  const pins = useReplyPins(trade.id, replies, viewer);
  const [details, setDetails] = useLocalPref<boolean>("jaguar-review-details", true);
  const [topFolded, setTopFolded] = useLocalPref<boolean>("jaguar-review-top-folded", false);
  useNoPageScroll();
  // A new answer from the database is a new copy of the same trade: only what's in it counts.
  const facts = JSON.stringify(trade);
  const replay = useMemo(() => {
    const same = JSON.parse(facts) as typeof trade;
    return example ? exampleReplay(same, openedPageAt) : replayOfClassTrade(same);
  }, [facts, example, openedPageAt]);

  // The chart's bar takes over from a folded top bar; with no chart there is nothing to take over.
  const showTop = !topFolded || !replay;
  const detailsButton = (
    <IconButton
      label={details ? "Hide the details" : "Show the details"}
      on={details}
      onClick={() => setDetails(!details)}
    >
      <PanelRight className="size-4" />
    </IconButton>
  );
  return (
    <div className="bg-background fixed inset-0 z-50 flex flex-col">
      {showTop && (
        <header className="border-border flex h-13 shrink-0 items-center gap-2.5 border-b px-2">
          <IconLink href={backHref} label={VIEW_WORDS[viewer].back}>
            <ArrowLeft className="size-4" />
          </IconLink>
          <Face student={student} className="size-8 text-[11px]" />
          <div className="min-w-0">
            <h1 dir="auto" className="truncate text-[13.5px] leading-tight font-semibold">
              {student.name}
            </h1>
            <p className="text-muted tabular truncate text-[12px]">
              {tradeText(trade)},{" "}
              {found.running
                ? `opened ${sinceText(trade.openedAt, now)}`
                : `${shortDay(trade.openedAt)}, ${clockTime(trade.openedAt)} to ${clockTime(found.trade.closedAt)}`}
            </p>
          </div>
          <p className="ml-4 shrink-0 text-[14px] font-semibold">
            <HowItStands found={found} replay={replay} />
            <span className="text-muted ml-1.5 text-[12px] font-normal">
              {found.running ? "right now" : "result"}
            </span>
          </p>
          <div className="ml-auto flex shrink-0 items-center gap-0.5">
            {found.count > 1 && (
              <nav aria-label="Other trades" className="mr-2 flex items-center">
                <IconLink href={found.earlier && hrefOf(found.earlier)} label="Earlier trade">
                  <ChevronLeft className="size-4" />
                </IconLink>
                <span className="text-muted tabular px-1 text-[12px]">
                  {found.place} of {found.count}
                </span>
                <IconLink href={found.later && hrefOf(found.later)} label="Later trade">
                  <ChevronRight className="size-4" />
                </IconLink>
              </nav>
            )}
            {replay && (
              <IconButton
                label="Hide this bar: more room for the chart"
                onClick={() => setTopFolded(true)}
              >
                <ChevronUp className="size-4" />
              </IconButton>
            )}
            {detailsButton}
          </div>
        </header>
      )}

      <div className="flex min-h-0 flex-1">
        <section aria-label="Chart" className="min-w-0 flex-1">
          {replay ? (
            <ReviewChart
              // Another trade, or one that just closed, starts its own replay.
              key={`${trade.id} ${found.running}`}
              tradeId={trade.id}
              trade={replay}
              pins={pins.board}
              toolbarStart={
                !showTop && (
                  <button
                    type="button"
                    onClick={() => setTopFolded(false)}
                    title="Show the top bar"
                    className="hover:bg-foreground/5 mr-1 flex h-7 max-w-48 items-center gap-1.5 rounded-md px-1.5 text-[12.5px] font-semibold"
                  >
                    <Face student={student} className="size-5 text-[8px]" />
                    <bdi className="truncate">{student.name}</bdi>
                    <ChevronDown aria-hidden className="text-muted size-3.5 shrink-0" />
                  </button>
                )
              }
              toolbarEnd={!showTop && detailsButton}
            />
          ) : (
            <p className="text-muted py-16 text-center text-[13px]">
              This trade came without its prices, so it can&apos;t be drawn.
            </p>
          )}
        </section>
        {details && (
          <aside
            aria-label="Details"
            className="border-border w-[300px] shrink-0 overflow-y-auto border-l"
          >
            <TradeDetails
              found={found}
              replay={replay}
              now={now}
              viewer={viewer}
              talk={
                <>
                  <TradeTalk
                    // Words typed about one trade never end up under another.
                    key={trade.id}
                    talking={talking}
                    replies={replies}
                    tradeId={trade.id}
                    studentName={student.name}
                    viewer={viewer}
                    isExample={example}
                    pins={replay ? pins : undefined}
                  />
                  {/* Only about the past: a better version of a running trade would be telling them to trade. */}
                  {!found.running && replay && (
                    <TradeFixes
                      classId={talk.classId}
                      tradeId={trade.id}
                      viewer={viewer}
                      hasDraft={!!fixes.hasDraft}
                      hrefOf={fixes.hrefOf}
                      sample={fixes.sample}
                    />
                  )}
                </>
              }
            />
          </aside>
        )}
      </div>

      <TradesDrawer found={found} hrefOf={hrefOf} viewer={viewer} />
    </div>
  );
}

/** The page underneath must not scroll behind this one. */
function useNoPageScroll() {
  useEffect(() => {
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = before;
    };
  }, []);
}

const ICON = "grid size-8 shrink-0 place-items-center rounded-md transition-colors";
const IDLE = "text-muted hover:text-foreground hover:bg-foreground/5";

function IconButton({
  label,
  on,
  onClick,
  children,
}: {
  label: string;
  on?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={on}
      title={label}
      onClick={onClick}
      className={cn(ICON, on ? "bg-foreground/5 text-foreground" : IDLE)}
    >
      {children}
    </button>
  );
}

/** One that leads nowhere stays in its place, faded, so the buttons never jump. */
function IconLink({
  href,
  label,
  children,
}: {
  href?: string;
  label: string;
  children: ReactNode;
}) {
  return href ? (
    <Link href={href} scroll={false} aria-label={label} title={label} className={cn(ICON, IDLE)}>
      {children}
    </Link>
  ) : (
    <span aria-hidden className={cn(ICON, "text-muted opacity-40")}>
      {children}
    </span>
  );
}
