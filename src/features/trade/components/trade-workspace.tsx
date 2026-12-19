"use client";
/**
 * The Trade page workspace (desktop, lg+). Owns the shared state (symbol,
 * timeframe, side, order type, ticket fields, panel layout) so the chart,
 * order panel and positions panel always agree, and runs the paper engine.
 *
 * TradingView / EdgeFlo style: one white screen, no page scroll, panels sit
 * edge to edge separated by 1px lines. Both side panels fold away so the
 * chart can take the whole screen:
 *
 *   ┌ top bar: Trading · Balance · Open P&L · Equity · Daily loss · [Trade] ┐
 *   ├ routine banner ────────────────────────────────────────────────────────┤
 *   │ chart  (entry / SL / TP lines)             │ order panel (folds away)  │
 *   ├═ open / pending / closed ══════════════════┤                           │
 *   └────────────────────────────────────────────┴───────────────────────────┘
 *
 * Phones and tablets get <DesktopOnlyNotice /> instead (see trade-screen.tsx).
 */
import { ReviewYesterdayPrompt } from "@/features/journal/components/review-yesterday-prompt";
import { TabTitle } from "./tab-title";
import { REVENGE_ANSWERED_PREF } from "./account-bar";
import { mapReason, noTradeReason, revengeCheckDue } from "@/features/plan/plan-rules";
import { MAPPED_KEY, mappedToday, readMapped } from "../structure-map";
import { useActivePlan } from "@/features/plan/plan-store";
import { SPLIT_BE_PREF, SPLIT_PREF, splitParts, type SplitPlan } from "../split-targets";
import { exitMarks } from "../trade-parts";
import { useNow } from "@/features/plan/use-now";
import { SideRail, TradeSidePanel } from "./trade-side-panel";
import { useEffect, useMemo, useRef, useState } from "react";
import { ListOrdered } from "lucide-react";
import { formatQuote, priceDecimals } from "@/lib/format";
import { getLiveTick, onLiveTicks, useLiveTick } from "@/features/market/live-store";
import { cn } from "@/lib/utils";
import {
  isForex,
  isOffered,
  marketInfo,
  TICKER_SYMBOLS,
  intervalSpec,
  type TradeInterval,
} from "@/features/market/symbols";
import { useBookTicker } from "@/features/market/use-book-ticker";
import { latestBook } from "@/features/market/book-store";
import { marketFill } from "../fresh-quote";
import { computeTicket, defaultLevels, type OrderType, type Side } from "../order-math";
import {
  useDailyLimits,
  activeAccountInfo,
  freeMargin,
  lockReason,
  notify,
  onPrice,
  placeOrder,
  sayNotPlaced,
  settleApexDeposits,
  settleSwaps,
  todayStats,
  updatePosition,
  usePaperAccount,
  watchedSymbols,
  useAccounts,
} from "../paper-engine";
import { ClassDesk } from "@/features/classes/student/components/class-desk";
import { useClassDesk } from "@/features/classes/student/use-class-desk";
import { useLocalPref } from "../use-local-pref";
import { isTypingTarget, workspaceCommandForKey, type WorkspaceCommand } from "../chart-shortcuts";
import { readPins, togglePinned, WATCHLIST_PREF } from "../watchlist";
import { orderForLevel } from "@/features/market/order-book";
import { LOST_SETUP_PREF } from "@/features/hunt/lost-setups";
import {
  brokerQuote,
  DEFAULT_LEVERAGE,
  isCentAccount,
  leverageOptions,
  spreadFor,
} from "../paper-account";
import { useOpenPnl } from "../use-open-pnl";
import { AccountBar } from "./account-bar";
import { MarketPicker } from "./market-picker";
import { analysisLines } from "../analysis-lines";
import { ModeNotice, useWorkMode, WorkModeSwitch } from "./work-mode";
import { ConfirmHost, confirmAction } from "./confirm-dialog";
import { EngineToasts } from "./engine-toasts";
import { FeelingCheck } from "@/features/journal/components/feeling-check";
import { OrderPanel, WRONG_IF_PREF, type TicketFields } from "./order-panel";
import {
  PositionsPanel,
  POSITIONS_STRIP_HEIGHT,
  type PositionsTab,
  type TradeSelection,
} from "./positions-panel";
import { RoutineBanner, useRoutineLock } from "./routine-banner";
import { VELA_INDICATORS_KEY } from "@/features/charting/vela-indicators";
import { slimSidebar } from "@/components/layout/platform-sidebar";
import { ChallengeStrip } from "@/features/challenge/components/challenge-strip";
import { commissionText, leverageFor, marketGroup } from "@/features/challenge/rules";
import { setViewedSymbol } from "@/features/market/feed-health";
import { useActiveChallenge } from "@/features/challenge/use-challenge";
import type { BoxLevels } from "./drawing-layer";
import { getDrawings, saveDrawings } from "../drawings-store";
import { addPriceAlert, movePriceAlert, removePriceAlert, usePriceAlerts } from "../price-alerts";
import {
  LayoutMenu,
  layoutGrid,
  LIGHT_FROM,
  MAX_CHARTS,
  paneSpan,
  toChartCount,
  type ChartCount,
} from "./chart-layout";
import { SavedLayoutsMenu, type SavedLayout } from "./saved-layouts";
import { huntLevels } from "@/features/hunt/hunt";
import { useHuntStop } from "@/features/hunt/use-hunt-stop";
import { checkLostSetup, orderCheck } from "@/features/hunt/lost-setups";
import { LostSetupBody } from "@/features/hunt/components/lost-setup-body";
import { useReviews } from "@/features/journal/journal-store";
import { bestWorst, hourStats } from "@/features/mirror/hours";
import { getHunt, setMatchStatus } from "@/features/hunt/hunt-store";
import {
  TimeframePicker,
  TradeChart,
  type ChartLine,
  type ChartMarker,
  type PlaceKind,
} from "./trade-chart";

type Pane = { symbol: string; interval: TradeInterval };
/** Default markets for extra panes: the next coins in the list, 1h. */
const DEFAULT_PANES: Pane[] = Array.from({ length: MAX_CHARTS }, (_, i) => ({
  symbol: TICKER_SYMBOLS[i % TICKER_SYMBOLS.length].symbol,
  interval: "1h",
}));
function readPanes(raw: string): Pane[] {
  try {
    const p = JSON.parse(raw) as Pane[];
    // A market Jaguar no longer offers (e.g. NZD/USD) falls back to that pane's default.
    // Older saves held 5 panes: the rest get their defaults.
    if (Array.isArray(p))
      return DEFAULT_PANES.map((d, i) => (p[i] && isOffered(p[i].symbol) ? p[i] : d));
  } catch {}
  return DEFAULT_PANES;
}

const toField = (n: number) => n.toFixed(priceDecimals(n));
const parse = (s: string) =>
  s.trim() === "" || !Number.isFinite(Number(s)) ? undefined : Number(s);

/** Each part of the workspace is a card: a thin border and soft corners (see the layout below). */
const PANEL_CARD = "border-border rounded-lg border";

export function TradeWorkspace({
  initialSymbol,
  huntMatchId,
}: {
  initialSymbol?: string;
  /** "Hunt it": pre-fill the order from this Hunt match. */
  huntMatchId?: string;
}) {
  const [symbol, setSymbol] = useState<string>(initialSymbol ?? TICKER_SYMBOLS[0].symbol);
  // The connection screen watches this market's price feed (connection-pause.tsx).
  useEffect(() => {
    setViewedSymbol(symbol);
    return () => setViewedSymbol(null);
  }, [symbol]);
  // Your last timeframe comes back next visit (e.g. stay on 1m).
  const [savedInterval, setInterval] = useLocalPref<string>("jaguar-chart-interval", "5m");
  // Seconds charts are crypto only: forex falls back to 1 minute.
  const savedSpec = intervalSpec(savedInterval);
  const interval: TradeInterval = !savedSpec
    ? "5m"
    : savedSpec.cryptoOnly && isForex(symbol)
      ? "1m"
      : savedSpec.value;
  const [side, setSide] = useState<Side>("buy");
  const [orderType, setOrderType] = useState<OrderType>("market");
  const [fields, setFields] = useState<TicketFields>({
    entryPrice: "",
    stopLoss: "",
    takeProfit: "",
    riskPercent: "0.5",
  });
  const [positionsTab, setPositionsTab] = useState<PositionsTab>("open");
  /** Positions panel maximised over the chart (like TradingView's ⤢). */
  const [positionsMax, setPositionsMax] = useState(false);
  /** Chart BUY/SELL waiting to be placed or cancelled. */
  const [preview, setPreview] = useState<Side | null>(null);
  // ---- Multi-chart layout: the ACTIVE pane uses symbol / interval above ----
  const [chartCount, setChartCount] = useLocalPref<number>("jaguar-chart-layout", 1);
  const [wrongIf, setWrongIf] = useLocalPref<string>(WRONG_IF_PREF, "");
  // The chart's top bar can be hidden for more room; its timeframes then sit in the header.
  const [chartBarHidden, setChartBarHidden] = useLocalPref<boolean>(
    "jaguar-chart-bar-hidden",
    false,
  );
  const count = toChartCount(chartCount);
  const [panesRaw, setPanesRaw] = useLocalPref<string>("jaguar-chart-panes", "");
  const panes = readPanes(panesRaw);
  const [activePaneRaw, setActivePane] = useState(0);
  // Layout shrunk (e.g. back to 1 chart): the first pane is the active one.
  const activePane = activePaneRaw < count ? activePaneRaw : 0;
  /** Multi-chart: one full-height drawing tools column, used by the active pane. */
  const [toolsSlot, setToolsSlot] = useState<HTMLDivElement | null>(null);
  /** Multi-chart: the one toolbar across the top, used by the active pane. */
  const [toolbarSlot, setToolbarSlot] = useState<HTMLDivElement | null>(null);
  /** Multi-chart: every chart shows the selected chart's market (on unless you turn it off). */
  const [syncSymbol, setSyncSymbol] = useLocalPref<boolean>("jaguar-chart-sync-symbol", true);
  function activate(j: number) {
    if (j === activePane) return;
    const next = [...panes];
    next[activePane] = { symbol, interval };
    setPanesRaw(JSON.stringify(next));
    setActivePane(j);
    // Same market on every chart: selecting another chart keeps the market.
    if (!syncSymbol) setSymbol(next[j].symbol);
    setInterval(next[j].interval);
    setPlaceMode(null);
  }
  function changeLayout(n: ChartCount) {
    if (activePane >= n) activate(0);
    setChartCount(n);
  }
  // Saved layouts also keep the chart type, indicators and volume (shared by all charts).
  const [chartType, setChartType] = useLocalPref<string>("jaguar-chart-type", "candles");
  const [indicatorsRaw, setIndicatorsRaw] = useLocalPref<string>("jaguar-indicators", "");
  const [velaStudiesRaw, setVelaStudiesRaw] = useLocalPref<string>(VELA_INDICATORS_KEY, "");
  const [showVolume, setShowVolume] = useLocalPref<boolean>("jaguar-show-volume", false);
  function layoutSnapshot() {
    const all = [...panes];
    all[activePane] = { symbol, interval };
    return {
      count,
      panes: all,
      active: activePane,
      chartType,
      indicators: indicatorsRaw,
      velaIndicators: velaStudiesRaw,
      showVolume,
    };
  }
  function applyLayout(l: SavedLayout) {
    const n = toChartCount(l.count);
    const all = readPanes(JSON.stringify(l.panes));
    const j = l.active < n ? l.active : 0;
    setPanesRaw(JSON.stringify(all));
    setChartCount(n);
    setActivePane(j);
    setSymbol(all[j].symbol);
    setInterval(all[j].interval);
    setChartType(l.chartType);
    setIndicatorsRaw(l.indicators);
    setVelaStudiesRaw(l.velaIndicators ?? "");
    setShowVolume(l.showVolume);
    setPlaceMode(null);
  }
  function setPaneInterval(j: number, value: TradeInterval) {
    const next = [...panes];
    next[j] = { ...next[j], interval: value };
    setPanesRaw(JSON.stringify(next));
  }
  const [placeMode, setPlaceMode] = useState<PlaceKind | null>(null);
  const priceAlerts = usePriceAlerts();
  /** Trade picked in the positions table, shown on the chart. */
  const [selection, setSelection] = useState<TradeSelection | null>(null);

  // Esc clears the shown trade (when no chart tool is armed).
  useEffect(() => {
    if (!selection) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSelection(null);
        setPreview(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selection]);

  // Esc cancels the "Place on chart" tool.
  useEffect(() => {
    if (!placeMode) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPlaceMode(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [placeMode]);

  // The sidebar starts as icons here, so the chart gets the width.
  useEffect(() => slimSidebar(), []);

  // Layout preferences, remembered between visits.
  // Analysis mode: the chart and its tools only (work-mode.tsx).
  const [workMode, setWorkMode] = useWorkMode();
  const analysis = workMode === "analysis";
  const [orderPanelOpen, setOrderPanelOpen] = useLocalPref<boolean>(
    "jaguar-trade-order-panel",
    true,
  );
  const [planOpen, setPlanOpen] = useLocalPref<boolean>("jaguar-trade-plan-open", false);
  const [positionsOpen, setPositionsOpen] = useLocalPref<boolean>(
    "jaguar-trade-positions-open",
    false,
  );
  /** The whole trades panel closed; a Trades button on the chart reopens it. */
  const [positionsHidden, setPositionsHidden] = useLocalPref<boolean>(
    "jaguar-trade-positions-hidden",
    false,
  );
  const [positionsHeight, setPositionsHeight] = useLocalPref<number>(
    "jaguar-trade-positions-h",
    240,
  );
  const columnRef = useRef<HTMLDivElement>(null);
  /** The position box whose levels filled the ticket: cleared once the order is in. */
  const boxRef = useRef<{ symbol: string; id: string } | null>(null);

  const account = usePaperAccount();
  const reviews = useReviews();
  // Your best and worst hours (Mirror), shaded on the chart.
  const hourBands = useMemo(() => {
    const bw = bestWorst(hourStats(account.closed));
    return bw ? { best: bw.best.map((h) => h.hour), worst: bw.worst.map((h) => h.hour) } : null;
  }, [account.closed]);
  const [lostCheck] = useLocalPref<boolean>(LOST_SETUP_PREF, true);
  const limits = useDailyLimits();
  const openPnl = useOpenPnl();
  // Leverage, remembered per market type: crypto 10:1 and forex 50:1 by default
  // (TradingView's paper trading defaults).
  const [cryptoLeverage, setCryptoLeverage] = useLocalPref<number>(
    "jaguar-leverage-crypto",
    DEFAULT_LEVERAGE.crypto,
  );
  const [forexLeverage, setForexLeverage] = useLocalPref<number>(
    "jaguar-leverage-forex",
    DEFAULT_LEVERAGE.forex,
  );
  // A challenge uses the firm's leverage; it can't be changed.
  const challenge = useActiveChallenge();
  const leverage = challenge
    ? leverageFor(challenge.preset, symbol)
    : isForex(symbol)
      ? forexLeverage
      : cryptoLeverage;
  const setLeverage = isForex(symbol) ? setForexLeverage : setCryptoLeverage;
  // Accounts live in this browser, so the server can't know if trading is
  // locked: decide it once the page is running (no hydration mismatch).
  const hydrated = useNow() > 0;
  const routineLock = useRoutineLock();
  // Your own no-trade times and "map before you trade" (Strategy settings, plan-rules.ts).
  const lockPlan = useActivePlan();
  const lockNow = useNow();
  const [mappedRaw] = useLocalPref<string>(MAPPED_KEY, "");
  const disciplineLock =
    lockPlan && lockNow
      ? (noTradeReason(lockPlan.risk, lockNow) ??
        mapReason(lockPlan.risk, mappedToday(readMapped(mappedRaw), symbol, lockNow)))
      : undefined;
  const locked = hydrated
    ? (lockReason(account, symbol) ?? (challenge ? null : (routineLock ?? disciplineLock ?? null)))
    : null;
  // Live bid/ask. Right after switching markets the first bookTicker message can
  // take a few seconds, so fall back to the last traded price (already streaming
  // for every market) to keep the ticket usable instantly.
  const book = useBookTicker(symbol);
  const lastTrade = useLiveTick(symbol);
  // Exchange mid price -> broker-style quote with a Standard-account spread.
  const mid = book ? (book.bid + book.ask) / 2 : lastTrade?.price;
  const quote = mid !== undefined ? brokerQuote(mid, symbol) : undefined;
  const market = marketInfo(symbol)!;
  const marketPrice = quote ? (side === "buy" ? quote.ask : quote.bid) : undefined;

  // ---- Run the paper engine: every live tick checks fills, stops, targets and swap ----
  useEffect(() => {
    // Charge any nights missed while the app was closed, and pay in any Apex
    // monthly deposits that came due. Neither needs a tick: check once a minute too.
    const settle = () => {
      settleSwaps();
      settleApexDeposits();
    };
    settle();
    const id = window.setInterval(settle, 60_000);
    return () => window.clearInterval(id);
  }, []);
  useEffect(
    () =>
      onLiveTicks(() => {
        for (const s of watchedSymbols()) {
          const tick = getLiveTick(s);
          if (tick) onPrice(s, tick.price);
        }
      }),
    [],
  );

  // ---- Fresh default levels whenever the market, side or order type changes ----
  // ("Adjusting state while rendering": React's recommended alternative to an effect.)
  // SL 1% away, TP 2% away (1:2), anchored to the price at that moment so the
  // lines stay put instead of following every tick.
  // (Not on order-type changes: placing an entry on the chart switches the type,
  // and that must not wipe the levels the trader just placed.)
  const seedKey = `${symbol}|${side}`;
  const [seededKey, setSeededKey] = useState<string | null>(null);

  // ---- "Hunt it": direction, stop and target from the Hunt match, once ----
  const [huntDone, setHuntDone] = useState(!huntMatchId);
  const { settings: huntStop } = useHuntStop();
  if (!huntDone && quote) {
    setHuntDone(true);
    const m = getHunt().matches.find((x) => x.id === huntMatchId);
    const setup = m && getHunt().setups.find((x) => x.id === m.setupId);
    if (m && setup && m.symbol === symbol) {
      const s: Side = setup.direction === "long" ? "buy" : "sell";
      const price = s === "buy" ? quote.ask : quote.bid;
      const lv = huntLevels(setup, m.bars, price, huntStop);
      setSide(s);
      setOrderType("market");
      setOrderPanelOpen(true);
      setSeededKey(`${symbol}|${s}`);
      setFields((f) => ({
        ...f,
        entryPrice: "",
        stopLoss: toField(lv.stop),
        takeProfit: toField(lv.target),
      }));
      if (intervalSpec(m.interval)) setInterval(m.interval);
      setPreview(s);
      setMatchStatus(m.id, "taken");
      notify({
        tone: "neutral",
        title: `Hunt filled your ${s === "buy" ? "buy" : "sell"}: ${setup.name}`,
        detail: `Stop just beyond the last candles, target about ${lv.rr}x your risk. Check them, move them if you like, then place it. Nothing is sent yet.`,
      });
    }
  }
  if (marketPrice !== undefined && seededKey !== seedKey) {
    setSeededKey(seedKey);
    const { stopLoss, takeProfit } = defaultLevels(side, marketPrice);
    setFields((f) => ({
      ...f,
      entryPrice: toField(marketPrice),
      stopLoss: toField(stopLoss),
      takeProfit: toField(takeProfit),
    }));
  }

  const entry = orderType === "market" ? marketPrice : parse(fields.entryPrice);
  const ticket = computeTicket({
    symbol,
    side,
    type: orderType,
    entry,
    stopLoss: parse(fields.stopLoss),
    takeProfit: parse(fields.takeProfit),
    riskPercent: parse(fields.riskPercent),
    balance: account.balance,
    marketPrice,
    leverage,
    freeMargin: freeMargin(account, openPnl),
    maxRiskPercent: limits.maxRiskPercent, // your plan's rule, or the safe default
    spreadPct: mid ? spreadFor(mid, symbol) / mid : undefined,
    leverageOptions: challenge ? [leverageFor(challenge.preset, symbol)] : leverageOptions(symbol),
    commissionPerLot: challenge?.preset.commissionPerLot,
    commissionPct: challenge?.preset.commissionPct?.[marketGroup(symbol)],
    centAccount: isCentAccount(account.startingBalance),
  });

  // Trading for a mentor's class: its assignment, questions and rules (features/classes).
  const accounts = useAccounts();
  const classId = accounts.list.find((a) => a.id === accounts.active)?.mentorClass?.id;
  const desk = useClassDesk(classId, account, {
    symbol,
    side,
    orderType,
    entry,
    stop: parse(fields.stopLoss),
    target: parse(fields.takeProfit),
    loss: ticket.lossAtStop,
  });

  // ---- The trade picked in the table (found by id: an open trade keeps its id when it closes) ----
  const selOpen = selection ? account.positions.find((p) => p.id === selection.id) : undefined;
  const selPending = selection ? account.pending.find((o) => o.id === selection.id) : undefined;
  const selClosed = selection ? account.closed.find((t) => t.id === selection.id) : undefined;
  const selected = selOpen ?? selPending ?? selClosed;
  function selectTrade(sel: TradeSelection | null) {
    setSelection(sel);
    if (sel) setPositionsMax(false); // show it on the chart
    if (sel && sel.symbol !== symbol) setSymbol(sel.symbol);
  }

  // ---- Lines on the chart ----
  // Open positions on this market: solid; their SL / TP drag to move the real position.
  // The order ticket (while the panel is open): dashed; dragging edits the form.
  const livePrice = () => getLiveTick(symbol)?.price ?? marketPrice ?? 0;
  const short = (n: number) => String(Number(n.toPrecision(4)));
  const chartLines: ChartLine[] = [];
  // Price alerts on this market: amber dashed lines; drag one to move the alert.
  for (const a of priceAlerts) {
    if (a.symbol !== symbol || a.triggeredAt) continue;
    chartLines.push({
      id: `alert-${a.id}`,
      price: a.price,
      kind: "alert",
      style: "ticket",
      title: "Alert",
      priority: 0,
      onMove: (price) => movePriceAlert(a.id, price, livePrice() || price),
      onRemove: () => removePriceAlert(a.id),
    });
  }
  for (const p of account.positions) {
    if (p.symbol !== symbol) continue;
    chartLines.push({
      id: `${p.id}-entry`,
      price: p.entry,
      kind: "entry",
      style: "position",
      title: `${p.side === "buy" ? "Long" : "Short"} ${short(p.size)}`,
    });
    // Stop at the entry (breakeven): both lines sit on the same price, so the
    // stop's tag wins and says so; otherwise the stop seems to disappear.
    const atEntry = p.stopLoss === p.entry;
    chartLines.push({
      id: `${p.id}-sl`,
      price: p.stopLoss,
      kind: "sl",
      style: "position",
      title: atEntry
        ? `SL at entry · ${p.side === "buy" ? "Long" : "Short"} ${short(p.size)}`
        : "SL",
      ...(atEntry ? { priority: 4 } : {}),
      onMove: (price) => updatePosition(p.id, { stopLoss: price }, livePrice()),
    });
    if (p.takeProfit !== undefined) {
      chartLines.push({
        id: `${p.id}-tp`,
        price: p.takeProfit,
        kind: "tp",
        style: "position",
        title: "TP",
        onMove: (price) => updatePosition(p.id, { takeProfit: price }, livePrice()),
      });
    }
    // Take profit in parts: where each part that's still open closes.
    p.parts?.forEach((part, i) => {
      if (!part.done && !part.manual)
        chartLines.push({
          id: `${p.id}-part-${i}`,
          price: part.price,
          kind: "tp",
          style: "ticket",
          title: `TP ${i + 1} · ${Math.round(part.share * 100)}%`,
        });
    });
  }
  // Pending orders on this market: where they'll trigger, and their SL / TP.
  for (const o of account.pending) {
    if (o.symbol !== symbol) continue;
    const sel = selection?.id === o.id;
    const pr = sel ? 3 : 1; // a selected pending order wins the tag space
    const name = `${o.type === "limit" ? "Limit" : "Stop"} ${o.side}`;
    chartLines.push({
      id: `${o.id}-entry`,
      price: o.price,
      kind: "entry",
      style: "ticket",
      title: name,
      priority: pr,
    });
    chartLines.push({
      id: `${o.id}-sl`,
      price: o.stopLoss,
      kind: "sl",
      style: "ticket",
      title: "SL",
      priority: pr,
    });
    if (o.takeProfit !== undefined) {
      chartLines.push({
        id: `${o.id}-tp`,
        price: o.takeProfit,
        kind: "tp",
        style: "ticket",
        title: "TP",
        priority: pr,
      });
    }
  }
  // A selected CLOSED trade: where it entered, its levels, and where it exited.
  if (selClosed && selClosed.symbol === symbol) {
    const t = selClosed;
    chartLines.push({
      id: `${t.id}-entry`,
      price: t.entry,
      kind: "entry",
      style: "position",
      title: "Entry",
    });
    chartLines.push({
      id: `${t.id}-sl`,
      price: t.stopLoss,
      kind: "sl",
      style: "ticket",
      title: "SL",
    });
    if (t.takeProfit !== undefined) {
      chartLines.push({
        id: `${t.id}-tp`,
        price: t.takeProfit,
        kind: "tp",
        style: "ticket",
        title: "TP",
      });
    }
    // Each real exit at its own price ("Part 1 · 50%", then "TP hit"): never the
    // average of the parts, which is a price nothing happened at.
    for (const x of exitMarks(t))
      chartLines.push({
        id: `${t.id}-${x.id}`,
        price: x.price,
        kind: x.pnl >= 0 ? "tp" : "sl",
        style: "position",
        title: x.label,
      });
  }

  // ---- Markers: entry arrows for open trades here, plus the selected trade's entry / exit ----
  const chartMarkers: ChartMarker[] = [];
  const short2 = (n: number) => String(Number(n.toPrecision(4)));
  for (const p of account.positions) {
    if (p.symbol !== symbol) continue;
    chartMarkers.push({
      id: `${p.id}-in`,
      time: p.openedAt,
      kind: "entry",
      side: p.side,
      tone: selection?.id === p.id ? (p.side === "buy" ? "profit" : "loss") : "neutral",
      text: `${p.side === "buy" ? "Buy" : "Sell"} ${short2(p.size)}`,
    });
  }
  if (selClosed && selClosed.symbol === symbol) {
    const t = selClosed;
    chartMarkers.push({
      id: `${t.id}-in`,
      time: t.openedAt,
      kind: "entry",
      side: t.side,
      tone: t.side === "buy" ? "profit" : "loss",
      text: `${t.side === "buy" ? "Buy" : "Sell"} ${short2(t.size)}`,
    });
    for (const x of exitMarks(t))
      chartMarkers.push({
        id: `${t.id}-${x.id}-out`,
        time: x.at,
        kind: "exit",
        side: t.side,
        tone: x.pnl >= 0 ? "profit" : "loss",
        text: x.label,
        price: x.price,
      });
  }
  // Scroll window: from entry to exit (closed), or around the entry / order time.
  const focusRange = selClosed
    ? { key: selClosed.id, from: selClosed.openedAt, to: selClosed.closedAt }
    : selOpen
      ? { key: selOpen.id, from: selOpen.openedAt, to: selOpen.openedAt }
      : selPending
        ? { key: selPending.id, from: selPending.createdAt, to: selPending.createdAt }
        : undefined;
  const focusOnChart = selected && selected.symbol === symbol ? focusRange : undefined;

  if (orderPanelOpen) {
    const set = (key: keyof TicketFields) => (price: number) =>
      setFields((f) => ({ ...f, [key]: toField(price) }));
    if (orderType === "market" && entry !== undefined && parse(fields.stopLoss) !== undefined) {
      chartLines.push({
        id: "ticket-market",
        price: entry,
        kind: "entry",
        style: "ticket",
        title: `${side === "buy" ? "Buy" : "Sell"} market`,
      });
    }
    if (orderType !== "market" && entry !== undefined) {
      chartLines.push({
        id: "ticket-entry",
        price: entry,
        kind: "entry",
        style: "ticket",
        title: "Entry",
        onMove: set("entryPrice"),
      });
    }
    const sl = parse(fields.stopLoss);
    const tp = parse(fields.takeProfit);
    if (sl !== undefined) {
      chartLines.push({
        id: "ticket-sl",
        price: sl,
        kind: "sl",
        style: "ticket",
        title: "SL",
        onMove: set("stopLoss"),
      });
    }
    if (tp !== undefined) {
      chartLines.push({
        id: "ticket-tp",
        price: tp,
        kind: "tp",
        style: "ticket",
        title: "TP",
        onMove: set("takeProfit"),
      });
    }
  }

  /**
   * A level picked in the order book (DOM tab) or from the chart's + beside the
   * price: a limit or stop order there
   * (orderForLevel), with a starting stop and target to adjust. Like every
   * shortcut to an order, nothing is sent until you place it.
   */
  function readyOrderAt(s: Side, price: number) {
    if (!quote) return;
    const kind = orderForLevel(s, price, quote);
    const d = defaultLevels(s, price);
    setSide(s);
    setOrderType(kind);
    setSeededKey(`${symbol}|${s}`); // these levels win over the automatic seeding
    setFields((f) => ({
      ...f,
      entryPrice: toField(price),
      stopLoss: toField(d.stopLoss),
      takeProfit: d.takeProfit !== undefined ? toField(d.takeProfit) : "",
    }));
    notify({
      tone: "neutral",
      title: `${kind === "limit" ? "Limit" : "Stop"} ${s} ready at ${formatQuote(price)}`,
      detail: "Check the stop and target, then place it. Nothing is sent yet.",
    });
  }

  /**
   * A level clicked onto the chart. An entry away from the market becomes a
   * pending order: below the market a buy is a LIMIT (buy the dip), above it a
   * STOP (buy the breakout); mirrored for sells.
   */
  function placeOnChart(kind: PlaceKind, price: number) {
    if (kind === "alert") {
      addPriceAlert(symbol, price, livePrice() || price);
      return;
    }
    setOrderPanelOpen(true);
    if (kind === "sl") return setFields((f) => ({ ...f, stopLoss: toField(price) }));
    if (kind === "tp") return setFields((f) => ({ ...f, takeProfit: toField(price) }));
    setFields((f) => ({ ...f, entryPrice: toField(price) }));
    if (marketPrice !== undefined) {
      const below = price < marketPrice;
      setOrderType((side === "buy") === below ? "limit" : "stop");
    }
  }

  // Confirm new orders (beginners), unless the trader ticked "Don't ask me again".
  const [skipOrderConfirm, setSkipOrderConfirm] = useLocalPref<boolean>(
    "jaguar-trade-skip-order-confirm",
    false,
  );

  /** Position box -> order panel: side, entry (limit / stop), stop loss and target. */
  function applyBoxLevels(l: BoxLevels) {
    boxRef.current = { symbol, id: l.id };
    setOrderPanelOpen(true);
    setSide(l.side);
    // Changing side would re-seed default levels: mark this side as seeded so the box's levels win.
    setSeededKey(`${symbol}|${l.side}`);
    setFields((f) => ({
      ...f,
      entryPrice: toField(l.entry),
      stopLoss: toField(l.stopLoss),
      takeProfit: toField(l.takeProfit),
    }));
    const mid = quote ? (quote.bid + quote.ask) / 2 : undefined;
    if (mid !== undefined) {
      const near = Math.abs(l.entry - mid) / mid < 0.0005; // within 0.05%: just enter now
      setOrderType(near ? "market" : (l.side === "buy") === l.entry < mid ? "limit" : "stop");
    }
  }

  /**
   * SELL / BUY on the chart (like TradingView): nothing is sent yet. The order
   * panel switches to a market order on that side (it stays where it is), and
   * draggable SL / TP lines appear on the chart; dragging them updates the
   * panel. Place it from the panel, after the usual rule check and summary.
   * If the account is locked by a rule, say so straight away.
   */
  // ---- After a loss: "revenge trade, or stay disciplined?" (a Strategy setting) ----
  const activePlan = useActivePlan();
  const now = useNow();
  const [answeredLossAt, setAnsweredLossAt] = useLocalPref<number>(REVENGE_ANSWERED_PREF, 0);
  const lossToAskAbout = now
    ? revengeCheckDue(activePlan?.risk ?? {}, account.closed, now, answeredLossAt)
    : undefined;
  /** Asks once per loss; true when you choose to go on. */
  async function passAfterLossCheck(): Promise<boolean> {
    if (lossToAskAbout === undefined) return true;
    const ok = await confirmAction({
      title: "You just lost a trade. Is this one a revenge trade?",
      body: (
        <>
          Trading straight after a loss to win it back is how small losses turn into big ones. Take
          a breath. If this trade is in your plan, go ahead; if not, stepping away is the
          disciplined move. (You can switch this question off in Strategy.)
        </>
      ),
      confirmLabel: "It's in my plan",
      cancelLabel: "Stay disciplined",
      tone: "neutral",
    });
    if (ok) setAnsweredLossAt(lossToAskAbout);
    return ok;
  }

  function quickTrade(s: Side) {
    if (!quote) return;
    if (locked) {
      notify({
        tone: "loss",
        title: `${s === "buy" ? "Buy" : "Sell"} blocked by your rules`,
        detail: locked,
      });
      return;
    }
    const price = s === "buy" ? quote.ask : quote.bid;
    const keep = s === side && orderType === "market" && parse(fields.stopLoss) !== undefined;
    setPreview(s);
    setOrderPanelOpen(true);
    setOrderType("market");
    setSide(s);
    if (!keep) {
      const d = defaultLevels(s, price);
      setSeededKey(`${symbol}|${s}`); // these levels win over the automatic seeding
      setFields((f) => ({
        ...f,
        entryPrice: "",
        stopLoss: toField(d.stopLoss),
        takeProfit: d.takeProfit !== undefined ? toField(d.takeProfit) : "",
      }));
    }
    notify({
      tone: "neutral",
      title: `${s === "buy" ? "Buy" : "Sell"} ready: drag SL and TP on the chart`,
      detail: "Nothing is sent yet. Place it or cancel it from the bar on the chart.",
    });
  }

  // ---- TradingView's trading keys (chart-shortcuts.ts): Shift+B / Shift+S get a
  // market order ready, Shift+Alt+B / S a limit order; Alt+W pins this market.
  // Like the chart's BUY and SELL buttons, nothing is sent until you place it.
  const [pinsRaw, setPinsRaw] = useLocalPref<string>(WATCHLIST_PREF, "");
  function runWorkspaceCommand(c: WorkspaceCommand) {
    if (c.type === "watchlistAdd") {
      const pins = readPins(pinsRaw);
      if (pins.includes(symbol)) {
        return notify({
          tone: "neutral",
          title: `${market.displayName} is already pinned`,
          detail: "It's at the top of your watchlist.",
        });
      }
      setPinsRaw(JSON.stringify(togglePinned(pins, symbol)));
      return notify({
        tone: "neutral",
        title: `${market.displayName} pinned`,
        detail: "It's at the top of your watchlist.",
      });
    }
    if (analysis) {
      return notify({
        tone: "neutral",
        title: "Analysis mode",
        detail: "Switch to Trade mode to place orders.",
      });
    }
    if (c.kind === "market") return quickTrade(c.side);
    setSide(c.side);
    setOrderType("limit");
    setOrderPanelOpen(true);
    notify({
      tone: "neutral",
      title: `Limit ${c.side} ready`,
      detail: "Set the limit price in the order panel. Nothing is sent until you place it.",
    });
  }
  const runWorkspaceRef = useRef(runWorkspaceCommand);
  useEffect(() => {
    runWorkspaceRef.current = runWorkspaceCommand;
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || isTypingTarget(e.target) || document.querySelector("dialog[open]")) return;
      const c = workspaceCommandForKey(e);
      if (!c) return;
      e.preventDefault();
      runWorkspaceRef.current(c);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  async function place() {
    if (!ticket.ok || entry === undefined || desk?.isBlocked) return;
    if (!(await passAfterLossCheck())) return;
    // Did this setup lose for you before? One voice: the trade Hunt suggested
    // is judged by Hunt's own record of it, anything else by your lookalike
    // trades (lost-setups.ts orderCheck).
    const hunt = getHunt();
    const huntMatch = huntMatchId ? hunt.matches.find((x) => x.id === huntMatchId) : undefined;
    const check = orderCheck({
      symbol,
      side,
      huntMatch,
      huntSetup: huntMatch && hunt.setups.find((x) => x.id === huntMatch.setupId),
      matches: hunt.matches,
    });
    if (check.by === "hunt" && check.warn) {
      const go = await confirmAction({
        title: "Hunt's record on this setup is losing",
        body: (
          <>
            Hunt spotted &ldquo;{check.setupName}&rdquo; again. When it came before, it lost{" "}
            <b>{check.losses}</b> time{check.losses === 1 ? "" : "s"} and won <b>{check.wins}</b>.
            Take it only if it fits your plan today.
          </>
        ),
        confirmLabel: "Take it anyway",
        cancelLabel: "Don't take it",
        tone: "loss",
      });
      if (!go) return;
    } else if (check.by === "lookalike" && lostCheck) {
      const match = await Promise.race([
        checkLostSetup({ symbol, interval, side, closed: account.closed }),
        new Promise<null>((r) => window.setTimeout(() => r(null), 4000)),
      ]);
      if (match) {
        const r = reviews[match.trade.id];
        const go = await confirmAction({
          title: "You lost on a setup like this before",
          body: (
            <LostSetupBody
              now={match.now}
              before={match.bars}
              score={match.score}
              trade={match.trade}
              mistakes={(r?.mistakes ?? []).filter((m) => m !== "None")}
              feeling={r?.feelingIn}
              wins={match.wins}
              losses={match.losses}
            />
          ),
          confirmLabel: "Take it anyway",
          cancelLabel: "Don't take it",
          tone: "loss",
        });
        if (!go) return;
      }
    }
    // Apex always asks, and you type what you could lose (see apex.ts).
    const apex = !!activeAccountInfo().wild?.apex;
    if (!skipOrderConfirm || apex) {
      const asset = market.displayName.split("/")[0];
      const ok = await confirmAction({
        title: `${side === "buy" ? "Buy" : "Sell"} ${ticket.size.toFixed(ticket.sizeDecimals)} ${asset}?`,
        body: (
          <>
            {orderType === "market"
              ? `Market order, fills now at about ${entry.toLocaleString("en-US")}.`
              : `${orderType === "limit" ? "Limit" : "Stop"} order: ${side === "buy" ? "buys" : "sells"} only if the price ${(orderType === "limit") === (side === "buy") ? "drops" : "rises"} to ${entry.toLocaleString("en-US")}.`}{" "}
            Stop loss <b>{fields.stopLoss}</b>
            {fields.takeProfit ? (
              <>
                , take profit <b>{fields.takeProfit}</b>
              </>
            ) : null}
            . You risk <b>${ticket.lossAtStop.toFixed(2)}</b>
            {ticket.rewardAtTarget !== undefined && (
              <>
                {" "}
                to make <b>${ticket.rewardAtTarget.toFixed(2)}</b>
              </>
            )}
            .
            {!challenge && rrWarning(ticket.lossAtStop, ticket.rewardAtTarget) && (
              <span className="text-loss mt-2 block">
                {rrWarning(ticket.lossAtStop, ticket.rewardAtTarget)}
              </span>
            )}
          </>
        ),
        confirmLabel: `Place ${side} ${orderType === "market" ? "" : `${orderType} `}order`,
        tone: side === "buy" ? "profit" : "loss",
        ...(apex
          ? {
              typeToConfirm: {
                text: ticket.lossAtStop.toFixed(2),
                label: `Apex: type what you could lose at your stop, ${ticket.lossAtStop.toFixed(2)}`,
              },
            }
          : { dontAskAgain: (checked: boolean) => checked && setSkipOrderConfirm(true) }),
      });
      if (!ok) return;
    }
    // A market order fills at the newest price now, not the one from before the
    // confirm dialog: like a real broker, the price when the order arrives (fresh-quote.ts).
    let fillAt = entry;
    if (orderType === "market") {
      const fill = marketFill(
        side,
        symbol,
        parse(fields.stopLoss),
        isForex(symbol) ? undefined : latestBook(symbol),
        getLiveTick(symbol)?.price,
      );
      if ("error" in fill) {
        sayNotPlaced(fill.error);
        return;
      }
      fillAt = fill.price;
    }
    const error = placeOrder({
      symbol,
      displayName: market.displayName,
      side,
      type: orderType,
      price: fillAt,
      size: ticket.size,
      stopLoss: parse(fields.stopLoss)!,
      takeProfit: parse(fields.takeProfit),
      leverage,
      // Take profit in parts (order ticket): levels from this order's entry and stop.
      parts: splitParts(
        (localStorage.getItem(SPLIT_PREF) as SplitPlan | null) ?? "none",
        side,
        entry,
        parse(fields.stopLoss)!,
        parse(fields.takeProfit),
      ),
      beAfterFirst: localStorage.getItem(SPLIT_BE_PREF) !== "false",
      wrongIf: wrongIf.trim() || undefined,
      forClass: desk?.tag,
    });
    if (error) {
      sayNotPlaced(error);
      return;
    }
    setWrongIf(""); // the sentence belongs to this trade
    desk?.reset(); // and so do the answers for the class
    // Show the new trade, and start the next ticket from fresh levels.
    setPositionsTab(orderType === "market" ? "open" : "pending");
    setPositionsOpen(true);
    setPositionsHidden(false);
    setSeededKey(null);
    setPreview(null);
    // The order now has its own lines on the chart: drop the planning box so
    // the chart stays clean instead of showing both on top of each other.
    const box = boxRef.current;
    if (box && box.symbol === symbol) {
      saveDrawings(
        symbol,
        getDrawings(symbol).filter((d) => d.id !== box.id),
      );
    }
    boxRef.current = null;
  }

  return (
    <div className="bg-backdrop flex h-dvh flex-col">
      {/* Says which mode you just switched to (work-mode.tsx). */}
      <ModeNotice />
      {/* The browser tab: market, live price, day change. */}
      <TabTitle symbol={symbol} />
      {/* Your first visit of the day: review yesterday's trades first? (Strategy setting) */}
      {!analysis && <ReviewYesterdayPrompt />}
      {!analysis && (
        <AccountBar
          showRoutine={!challenge}
          orderPanelOpen={orderPanelOpen}
          onOrderPanelChange={async (open) => {
            if (open && !(await passAfterLossCheck())) return;
            setOrderPanelOpen(open);
          }}
          afterLoss={lossToAskAbout !== undefined}
          symbol={symbol}
          onSymbolChange={setSymbol}
          priceAlerts={{
            symbol,
            interval,
            price: mid,
            onPickOnChart: () => setPlaceMode("alert"),
          }}
          extra={
            chartBarHidden && (
              <>
                <span className="bg-border mx-1 h-5 w-px" aria-hidden />
                <TimeframePicker
                  interval={interval}
                  onChange={setInterval}
                  forex={isForex(symbol)}
                />
              </>
            )
          }
        />
      )}
      {!analysis && (challenge ? <ChallengeStrip /> : <RoutineBanner />)}

      {/* Each part is its own card (chart, positions, panels), with a small gap on a
          soft grey backdrop (8px), like EdgeFlo: the panels no longer press against the
          chart, and the screen reads as separate pieces instead of one clump. */}
      <div className="bg-backdrop relative flex min-h-0 flex-1 gap-2 p-2">
        {/* ---- Chart + positions ---- */}
        <div ref={columnRef} className="relative flex min-w-0 flex-1 flex-col gap-2">
          {preview && preview === side && orderType === "market" && (
            <div className="border-border bg-surface absolute top-[50px] left-1/2 z-30 flex -translate-x-1/2 items-center gap-2 rounded-full border py-1 pr-1 pl-3 text-[12px] shadow-lg">
              <span
                className={
                  preview === "buy" ? "text-profit font-semibold" : "text-loss font-semibold"
                }
              >
                {preview === "buy" ? "Buy" : "Sell"} at market
              </span>
              <span className="text-muted">Drag SL / TP on the chart</span>
              <button
                type="button"
                onClick={() => void place()}
                className="bg-brand text-brand-foreground h-7 rounded-full px-3 font-semibold"
              >
                Place order
              </button>
              <button
                type="button"
                onClick={() => setPreview(null)}
                className="border-border hover:bg-foreground/5 h-7 rounded-full border px-3 font-medium"
                title="Cancel (Esc)"
              >
                Cancel
              </button>
            </div>
          )}
          <section
            aria-label="Chart"
            className={cn(
              `bg-surface relative min-h-0 flex-1 overflow-hidden ${PANEL_CARD}`,
              positionsMax && positionsOpen && !positionsHidden && "hidden",
            )}
          >
            {selected && (
              <div className="border-border bg-surface absolute top-12 left-1/2 z-20 flex -translate-x-1/2 items-center gap-2 rounded-full border py-1 pr-1 pl-3 text-[12px] shadow-md">
                <span className="text-muted">Viewing</span>
                <span className="font-semibold">
                  {marketInfo(selected.symbol)?.displayName}{" "}
                  {selPending
                    ? `${selPending.type} ${selPending.side} (pending)`
                    : selClosed
                      ? `${selClosed.side === "buy" ? "long" : "short"} (closed ${selClosed.pnl >= 0 ? "+" : "-"}$${Math.abs(selClosed.pnl).toFixed(2)})`
                      : `${selected.side === "buy" ? "long" : "short"} (open)`}
                </span>
                <button
                  type="button"
                  onClick={() => setSelection(null)}
                  aria-label="Stop showing this trade"
                  className="text-muted hover:text-foreground hover:bg-foreground/5 grid size-6 place-items-center rounded-full"
                >
                  ×
                </button>
              </div>
            )}
            {/* Multi-chart, like TradingView: one toolbar across the top for the
                selected chart, one drawing tools column, and the charts below
                with just their legend. */}
            <div className="flex h-full flex-col">
              {count > 1 && (
                <div
                  ref={setToolbarSlot}
                  className="bg-surface relative z-40 shrink-0"
                  aria-label="Toolbar for the selected chart"
                />
              )}
              <div className="flex min-h-0 flex-1">
                {count > 1 && <div ref={setToolsSlot} className="bg-surface flex shrink-0" />}
                <div
                  className={cn("bg-border grid h-full min-w-0 flex-1 gap-px", layoutGrid(count))}
                >
                  {Array.from({ length: count }, (_, i) => {
                    const isActive = i === activePane;
                    const pane = panes[i];
                    const layoutButton = (
                      <>
                        {analysis && <WorkModeSwitch />}
                        {positionsHidden && !analysis && (
                          <button
                            type="button"
                            onClick={() => setPositionsHidden(false)}
                            title="Show your open positions and orders"
                            className="text-muted hover:text-foreground hover:bg-foreground/5 flex h-8 shrink-0 items-center gap-1.5 rounded-md px-2 text-[12px] font-medium"
                          >
                            <ListOrdered className="size-4" />
                            Trades
                            {account.positions.length + account.pending.length > 0 && (
                              <span className="bg-brand/15 text-brand-ink tabular rounded px-1.5 text-[10.5px] font-semibold">
                                {account.positions.length + account.pending.length}
                              </span>
                            )}
                          </button>
                        )}
                        <SavedLayoutsMenu snapshot={layoutSnapshot} onApply={applyLayout} />
                        <LayoutMenu
                          count={count}
                          onChange={changeLayout}
                          syncSymbol={syncSymbol}
                          onSyncSymbolChange={setSyncSymbol}
                        />
                      </>
                    );
                    return (
                      <div
                        key={i}
                        onPointerDownCapture={() => activate(i)}
                        className={cn(
                          "relative min-h-0 min-w-0",
                          paneSpan(count, i),
                          // The other charts clip to their pane, so nothing spills over a
                          // neighbour; the selected one sits on top and doesn't clip, because
                          // its toolbar's menus open past its edges.
                          isActive ? "z-20" : "overflow-hidden",
                          count > 1 &&
                            isActive &&
                            "after:ring-brand after:pointer-events-none after:absolute after:inset-0 after:z-30 after:ring-2 after:ring-inset",
                        )}
                      >
                        {isActive ? (
                          <TradeChart
                            symbol={symbol}
                            displayName={market.displayName}
                            showLegend={count > 1}
                            interval={interval}
                            onIntervalChange={setInterval}
                            lines={analysis ? analysisLines(chartLines) : chartLines}
                            markers={chartMarkers}
                            focusRange={focusOnChart}
                            placeMode={placeMode}
                            onUseLevels={
                              analysis
                                ? async (l) => {
                                    const ok = await confirmAction({
                                      title: "Switch to Trade mode to place this order?",
                                      body: (
                                        <>
                                          Analysis mode only shows the chart. In Trade mode the
                                          order panel opens with this entry, stop and target filled
                                          in. You still check it and press Place.
                                        </>
                                      ),
                                      confirmLabel: "Switch to Trade mode",
                                    });
                                    if (!ok) return;
                                    setWorkMode("trade");
                                    applyBoxLevels(l);
                                  }
                                : applyBoxLevels
                            }
                            riskAmount={ticket.riskAmount || undefined}
                            quote={quote}
                            onQuickTrade={analysis ? undefined : quickTrade}
                            onPlaceModeChange={setPlaceMode}
                            onPlace={analysis ? undefined : placeOnChart}
                            toolbarExtra={layoutButton}
                            onAddAlert={(price) => placeOnChart("alert", price)}
                            onPickLevel={
                              analysis
                                ? undefined
                                : (s, price) => {
                                    setOrderPanelOpen(true);
                                    readyOrderAt(s, price);
                                  }
                            }
                            dense={count > LIGHT_FROM}
                            toolbarStart={
                              analysis && (
                                <>
                                  <MarketPicker
                                    variant="header"
                                    symbol={symbol}
                                    onChange={setSymbol}
                                  />
                                  <span className="bg-border mx-1 h-5 w-px" aria-hidden />
                                </>
                              )
                            }
                            toolbarHidden={chartBarHidden && !analysis}
                            onToolbarHiddenChange={setChartBarHidden}
                            toolsSlot={count > 1 ? toolsSlot : null}
                            toolbarSlot={count > 1 ? toolbarSlot : null}
                            hours={hourBands}
                          />
                        ) : (
                          <TradeChart
                            compact
                            light={count > LIGHT_FROM}
                            dense={count > LIGHT_FROM}
                            // Only the selected chart has a toolbar (in the bar on top, like
                            // TradingView), so the others keep their room for candles. Click a
                            // chart to select it.
                            toolbarHidden
                            symbol={syncSymbol ? symbol : pane.symbol}
                            displayName={
                              marketInfo(syncSymbol ? symbol : pane.symbol)?.displayName ??
                              pane.symbol
                            }
                            interval={pane.interval}
                            onIntervalChange={(v) => setPaneInterval(i, v)}
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </section>
          {!positionsHidden && !analysis && (
            <section
              aria-label="Positions"
              className={cn(
                `bg-surface shrink-0 overflow-hidden ${PANEL_CARD}`,
                positionsMax && positionsOpen && "min-h-0 flex-1",
              )}
              style={
                positionsMax && positionsOpen
                  ? undefined
                  : { height: positionsOpen ? positionsHeight : POSITIONS_STRIP_HEIGHT }
              }
            >
              <PositionsPanel
                open={positionsOpen}
                onOpenChange={(o) => {
                  setPositionsOpen(o);
                  if (!o) setPositionsMax(false);
                }}
                maximized={positionsMax && positionsOpen}
                onMaximizedChange={(m) => {
                  setPositionsMax(m);
                  if (m) setPositionsOpen(true);
                }}
                tab={positionsTab}
                onTabChange={setPositionsTab}
                onResize={(h) => {
                  setPositionsMax(false); // dragging the edge leaves maximised mode
                  setPositionsHeight(h);
                }}
                selectedId={selection?.id ?? null}
                onSelect={selectTrade}
                getMaxHeight={() => (columnRef.current?.clientHeight ?? 600) * 0.7}
                onHide={() => {
                  setPositionsHidden(true);
                  setPositionsMax(false);
                }}
              />
            </section>
          )}
        </div>

        {/* ---- Your whole plan, readable while you look at the chart ---- */}
        {/* Watchlist, alerts and your plan, in tabs (trade-side-panel.tsx). A card beside
            the chart, with the same gap as the order panel, down to 1024px; below that it
            floats over the chart's right side (as the order panel does). */}
        {planOpen && (
          <aside
            aria-label="Side panel"
            className={`bg-surface w-[284px] shrink-0 overflow-hidden max-lg:absolute max-lg:inset-y-2 max-lg:right-[56px] max-lg:z-40 max-lg:shadow-2xl ${PANEL_CARD}`}
          >
            <TradeSidePanel
              symbol={symbol}
              onSymbolChange={setSymbol}
              onClose={() => setPlanOpen(false)}
            />
          </aside>
        )}

        {/* ---- Order panel (folded away completely; the top bar's Trade button brings it back).
             Laptops: a column beside the chart. Tablets (< lg): it floats over the
             chart's right side instead, so the chart keeps its full width. ---- */}
        {orderPanelOpen && !analysis && (
          <aside
            aria-label="Order panel"
            className={`bg-surface w-[280px] shrink-0 overflow-hidden max-lg:absolute max-lg:inset-y-2 max-lg:right-[56px] max-lg:z-40 max-lg:shadow-2xl ${PANEL_CARD}`}
          >
            <OrderPanel
              symbol={symbol}
              onSymbolChange={setSymbol}
              side={side}
              onSideChange={setSide}
              orderType={orderType}
              onOrderTypeChange={setOrderType}
              quote={quote}
              fields={fields}
              onFieldsChange={(patch) => setFields((f) => ({ ...f, ...patch }))}
              entry={entry}
              ticket={ticket}
              onCollapse={() => setOrderPanelOpen(false)}
              tradesToday={todayStats(account).tradesToday}
              dailyLossUsed={todayStats(account).lossUsed}
              dailyLossLimit={limits.lossLimit}
              locked={locked}
              onPlace={place}
              onPickLevel={readyOrderAt}
              balance={account.balance}
              leverage={leverage}
              onLeverageChange={setLeverage}
              classDesk={desk && <ClassDesk desk={desk} />}
              classBlocked={desk?.isBlocked}
              // While the class is being fetched, don't flash the student's own setup.
              classRules={!!desk && (!!desk.task || (!desk.isKnown && !desk.problem))}
              challenge={
                challenge && {
                  firm: challenge.preset.firmName,
                  dailyUsed: Math.max(
                    0,
                    challenge.check.goals.find((g) => g.id === "daily")?.used ?? 0,
                  ),
                  dailyLimit: challenge.check.goals.find((g) => g.id === "daily")?.limit ?? 0,
                  leverage: leverageFor(challenge.preset, symbol),
                  commission: commissionText(challenge.preset),
                }
              }
            />
          </aside>
        )}

        {/* The strip at the right edge (it can be tucked away): opens the Watchlist, Alerts or Plan tab. */}
        <SideRail open={planOpen} onOpenChange={setPlanOpen} />
      </div>

      <EngineToasts orderPanelOpen={orderPanelOpen} />
      <FeelingCheck />
      <ConfirmHost />
    </div>
  );
}

/**
 * Plain warning when a trade passes the rules but the reward doesn't justify
 * the risk (below 1:1.5), or has no target at all.
 */
function rrWarning(risk: number, reward: number | undefined): string | null {
  if (reward === undefined)
    return "Heads up: no take profit. Passing your rules doesn't make it a good trade; decide where you'd take profit before you enter.";
  if (risk <= 0) return null;
  const rr = reward / risk;
  if (rr >= 1.5) return null;
  return `Heads up: you risk $${risk.toFixed(2)} to make $${reward.toFixed(2)} (1:${rr.toFixed(1)}). It passes your rules, but most traders want at least 1:1.5. Drag your take profit further, or skip this one.`;
}
