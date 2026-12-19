"use client";
import { ComebackNote } from "@/features/comeback/components/comeback-note";
import { secondOpinion } from "@/features/mirror/hours";
/**
 * The order panel (right column of the Trade workspace), modelled on EdgeFlo.
 *
 *   Order                                      [>>]  collapse to a slim rail
 *   Trading open · Within all guardrails   0 / 5 trades
 *   [ Symbol ▾ ]
 *   [ Market | Limit | Stop ]
 *   [ BUY @ ask ][ SELL @ bid ]              live prices, picks the side
 *   ── Levels ──  entry (limit/stop) · stop loss · take profit
 *   ── Size ────  risk % in  ->  size out (auto)
 *   ── Result ──  R:R bar (risk vs reward) · estimated fees
 *   [ Place BUY order · 0.0123 BTC @ market ]   (sticky at the bottom)
 *
 * All numbers come from computeTicket() (order-math.ts). The workspace owns
 * the ticket state because the chart draws the same entry / SL / TP lines.
 * Errors appear right under the field they belong to; errors block the
 * order, warnings only inform. Placing the order arrives with the
 * paper-trading engine (paper-engine.ts) via `onPlace`.
 */
import { SplitPicture } from "./split-picture";
import { useLocalPref } from "../use-local-pref";
import {
  SPLIT_BE_PREF,
  SPLIT_PLANS,
  SPLIT_PREF,
  splitParts,
  type SplitPlan,
} from "../split-targets";
import { usePaperAccount } from "../paper-engine";
import { useNow } from "@/features/plan/use-now";
import { orderNote, type MirrorTrade } from "@/features/mirror/mirror";
import { useLocalMoney } from "@/features/currency/use-local-money";
import { NewsHeadsUp } from "@/features/news/components/news-heads-up";
import { GuardrailSetup } from "@/features/plan/components/guardrail-setup";
import { useRiskSet } from "@/features/plan/plan-store";
import {
  AlertTriangle,
  Check,
  Minus,
  OctagonX,
  PanelRightClose,
  Plus,
  ScanFace,
} from "lucide-react";
import { useId, useState } from "react";
import { formatMoney, formatQuote, priceDecimals } from "@/lib/format";
import { cn } from "@/lib/utils";
import { isForex, marketInfo } from "@/features/market/symbols";
import { InfoTip } from "@/components/ui/info-tip";
import {
  riskPercentBack,
  sizeUpAfterLoss,
  timesText,
  type SizeUpWarning,
} from "../size-after-loss";
import { MarketPicker } from "./market-picker";
import { TradeExplainer } from "./trade-explainer";
import { OrderBookPanel } from "./order-book-panel";

const parseLevel = (s: string) => (s.trim() === "" || !(Number(s) > 0) ? undefined : Number(s));
import type { BookTicker } from "@/features/market/use-book-ticker";
import { leverageOptions, swapRate } from "../paper-account";
import { useDailyLimits } from "../paper-engine";
import { PlanPanel, PlanPlaceHint } from "@/features/plan/components/plan-panel";
import {
  priceStep,
  type OrderType,
  type Side,
  type Ticket,
  type TicketField,
  type TicketIssue,
  lotsText,
} from "../order-math";

/** What the user typed. Strings, so half-typed numbers ("59,7") don't fight the input. */
export type TicketFields = Record<TicketField, string>;

/** Which tab the order panel shows: the order form, or the order book (DOM). Remembered. */
const ORDER_PANEL_TAB_PREF = "jaguar-order-panel-tab";
const PANEL_TABS: { id: "order" | "dom"; label: string; title: string }[] = [
  { id: "order", label: "Order", title: "New order" },
  {
    id: "dom",
    label: "DOM",
    title: "Order book (depth of market): what's waiting to be bought and sold near the price",
  },
];

const ORDER_TYPES: { value: OrderType; label: string }[] = [
  { value: "market", label: "Market" },
  { value: "limit", label: "Limit" },
  { value: "stop", label: "Stop" },
];

export function OrderPanel({
  symbol,
  onSymbolChange,
  side,
  onSideChange,
  orderType,
  onOrderTypeChange,
  quote,
  fields,
  onFieldsChange,
  entry,
  ticket,
  onCollapse,
  tradesToday,
  dailyLossUsed,
  dailyLossLimit,
  locked,
  onPlace,
  onPickLevel,
  balance,
  leverage,
  onLeverageChange,
  challenge,
  classDesk,
  classRules = false,
  classBlocked = false,
}: {
  symbol: string;
  onSymbolChange: (symbol: string) => void;
  side: Side;
  onSideChange: (side: Side) => void;
  orderType: OrderType;
  onOrderTypeChange: (type: OrderType) => void;
  quote: BookTicker | undefined;
  fields: TicketFields;
  onFieldsChange: (patch: Partial<TicketFields>) => void;
  /** The price this order would fill at (live for market orders). */
  entry: number | undefined;
  ticket: Ticket;
  onCollapse: () => void;
  tradesToday: number;
  /** Losses from trades closed today (guardrail). */
  dailyLossUsed: number;
  dailyLossLimit: number;
  /** Why trading is locked (daily loss / max trades), or null. */
  locked: string | null;
  onPlace: () => void;
  /** A level clicked in the DOM tab: get that order ready (never sends it). */
  onPickLevel: (side: Side, price: number) => void;
  balance: number;
  leverage: number;
  onLeverageChange: (leverage: number) => void;
  /** On a class's account: the assignment, its questions and rules (features/classes). */
  classDesk?: React.ReactNode;
  /** The next trade is for an assignment, so the mentor's rules apply to it. */
  classRules?: boolean;
  /** A rule the mentor made a must is broken: no order until it is put right. */
  classBlocked?: boolean;
  /**
   * A prop-firm challenge account: only the firm's rules apply. Its daily loss
   * (open trades count), its fixed leverage; no Jaguar guardrails or plan warnings.
   */
  challenge?: {
    firm: string;
    dailyUsed: number;
    dailyLimit: number;
    leverage: number;
    /** e.g. "$3 a lot", or "$5 a lot forex, 0.065% crypto". */
    commission: string;
  };
}) {
  const [panelTabRaw, setPanelTab] = useLocalPref<string>(ORDER_PANEL_TAB_PREF, "order");
  const panelTab = panelTabRaw === "dom" ? "dom" : "order";
  const limits = useDailyLimits(); // your active plan's limits, or the safe defaults
  const storedRiskSet = useRiskSet(); // everyone chooses their guardrails once, before the first trade
  // A challenge has the firm's rules and a class has the mentor's, so neither asks a
  // trader to set their own first. Their own practice still asks, once.
  const riskSet = challenge || classRules ? true : storedRiskSet;
  /** Only the mentor's rules count: this student never chose guardrails of their own. */
  const mentorOnly = classRules && storedRiskSet === false;
  const market = marketInfo(symbol)!;
  const asset = market.displayName.split("/")[0];
  // Forex counts size in lots (1 lot = 100,000 units; gold: 100 ounces).
  const fx = isForex(symbol);
  const sizeText = fx
    ? lotsText(ticket.size, market.lotUnits ?? 1)
    : `${ticket.size.toFixed(ticket.sizeDecimals)} ${asset}`;
  const step = entry ? priceStep(entry) : 1;
  const isBuy = side === "buy";

  const issueFor = (field: TicketField) => ticket.issues.find((i) => i.field === field);
  const generalIssues = ticket.issues.filter((i) => !i.field);

  /** "−0.50% · 298.62" away from the entry, shown under SL / TP. */
  const distance = (value: string) => {
    const n = Number(value);
    if (!entry || !value || !(n > 0)) return undefined;
    const pct = ((n - entry) / entry) * 100;
    return `${pct >= 0 ? "+" : "−"}${Math.abs(pct).toFixed(2)}% · ${formatQuote(Math.abs(n - entry))}`;
  };

  return (
    <div className="flex h-full flex-col text-[11px]">
      {/* ---- Header ---- */}
      <div className="border-border flex h-10 shrink-0 items-stretch justify-between border-b pr-1.5 pl-1">
        {/* Order | DOM, like TradingView: the order book only shows when you pick it. */}
        <div role="tablist" aria-label="Order panel" className="flex items-stretch">
          {PANEL_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={panelTab === t.id}
              title={t.title}
              onClick={() => setPanelTab(t.id)}
              className={cn(
                "-mb-px border-b-2 px-2.5 text-[11px] font-semibold transition-colors",
                panelTab === t.id
                  ? "border-brand text-foreground"
                  : "text-muted hover:text-foreground border-transparent",
              )}
            >
              {t.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={onCollapse}
          aria-label="Collapse order panel"
          title="Collapse order panel"
          className="text-muted hover:text-foreground hover:bg-foreground/5 grid size-8 place-items-center rounded-md"
        >
          <PanelRightClose className="size-4" />
        </button>
      </div>

      {panelTab === "dom" ? (
        <OrderBookPanel
          symbol={symbol}
          quote={quote}
          onPick={(pickSide, price) => {
            onPickLevel(pickSide, price);
            setPanelTab("order"); // the form, ready to check and place
          }}
        />
      ) : (
        <>
          <div className="no-scrollbar flex-1 space-y-3 overflow-y-auto p-3">
            {/* A class comes first: whose rules count, before anything else. */}
            {classDesk}

            {/* ---- First trade: choose your guardrails (once, required) ---- */}
            {riskSet === false && <GuardrailSetup balance={balance} />}

            {/* ---- Big news due for this market soon (advice, never a block) ---- */}
            <NewsHeadsUp symbol={symbol} />

            {/* ---- Guardrail status (live) ---- */}
            <div className="flex items-center justify-between gap-3 text-[10px]">
              {locked ? (
                <span className="bg-loss/15 text-loss rounded-full px-2 py-0.5 font-semibold whitespace-nowrap">
                  Trading locked
                </span>
              ) : (
                <span className="flex items-center gap-2">
                  <span className="bg-profit/15 text-profit rounded-full px-2 py-0.5 font-semibold whitespace-nowrap">
                    Trading open
                  </span>
                  <span className="text-muted flex items-center gap-1">
                    <Check className="size-3.5" />{" "}
                    {challenge
                      ? `${challenge.firm} rules apply`
                      : mentorOnly
                        ? "Your mentor's rules apply"
                        : "Within guardrails"}
                  </span>
                </span>
              )}
              <span className="text-muted tabular whitespace-nowrap">
                <span className="text-foreground font-semibold">{tradesToday}</span>
                {Number.isFinite(limits.maxTrades)
                  ? ` / ${limits.maxTrades} trades`
                  : " trades today"}
              </span>
            </div>

            {/* Challenge: the firm's max daily loss, open trades included */}
            {challenge && (
              <div className="-mt-2">
                <div className="text-muted flex items-center justify-between text-[10px]">
                  <span className="flex items-center gap-1">
                    Max daily loss
                    <InfoTip title="Max daily loss">
                      <p>
                        The firm&apos;s rule: today&apos;s losses, <b>open trades included</b>, may
                        not reach {formatMoney(challenge.dailyLimit)}. Touch it and the challenge
                        fails.
                      </p>
                    </InfoTip>
                  </span>
                  <span className="tabular">
                    <span
                      className={cn(
                        "font-semibold",
                        challenge.dailyUsed > 0 ? "text-loss" : "text-foreground",
                      )}
                    >
                      {formatMoney(challenge.dailyUsed)}
                    </span>{" "}
                    / {formatMoney(challenge.dailyLimit)}
                  </span>
                </div>
                <div className="bg-surface-raised mt-1.5 h-1 overflow-hidden rounded-full">
                  <div
                    className="bg-loss h-full rounded-full transition-[width]"
                    style={{
                      width: `${Math.min(100, (challenge.dailyUsed / challenge.dailyLimit) * 100)}%`,
                    }}
                  />
                </div>
              </div>
            )}

            {/* Daily loss guardrail (hidden when you switched it off in your plan) */}
            {!challenge && Number.isFinite(dailyLossLimit) && (
              <div className="-mt-2">
                <div className="text-muted flex items-center justify-between text-[10px]">
                  <span className="flex items-center gap-1">
                    Daily loss
                    <InfoTip title="Daily loss limit">
                      <p>
                        Losses from trades you <b>closed today</b>, against your daily limit of{" "}
                        {formatMoney(dailyLossLimit)} ({limits.lossPercent}% of your starting
                        balance).
                      </p>
                      <p>
                        {limits.locks ? (
                          <>
                            When it&apos;s reached, trading <b>locks until tomorrow</b>.
                          </>
                        ) : (
                          <>
                            When it&apos;s reached, you get a <b>warning</b> (your guardrails say
                            &quot;just warn me&quot;).
                          </>
                        )}{" "}
                        This stops revenge trading: one bad day can&apos;t turn into a blown
                        account.
                      </p>
                    </InfoTip>
                  </span>
                  <span className="tabular">
                    <span
                      className={cn(
                        "font-semibold",
                        dailyLossUsed > 0 ? "text-loss" : "text-foreground",
                      )}
                    >
                      {formatMoney(dailyLossUsed)}
                    </span>{" "}
                    / {formatMoney(dailyLossLimit)}
                  </span>
                </div>
                <div className="bg-surface-raised mt-1.5 h-1 overflow-hidden rounded-full">
                  <div
                    className="bg-loss h-full rounded-full transition-[width]"
                    style={{
                      width: `${Math.min(100, (dailyLossUsed / dailyLossLimit) * 100)}%`,
                    }}
                  />
                </div>
              </div>
            )}

            {/* ---- Your active plan: checklist + rule warnings (not in a challenge) ---- */}
            {!challenge && !mentorOnly && (
              <PlanPanel
                symbol={symbol}
                riskPercent={parseLevel(fields.riskPercent) ?? 0}
                rewardRisk={ticket.riskReward}
                hasStop={Number(fields.stopLoss) > 0}
              />
            )}

            {/* ---- Market ---- */}
            <MarketPicker symbol={symbol} onChange={onSymbolChange} />

            {/* ---- Order type + side ---- */}
            <div className="space-y-2">
              <div
                role="tablist"
                aria-label="Order type"
                className="bg-surface-raised grid grid-cols-3 rounded-lg p-1"
              >
                {ORDER_TYPES.map((t) => (
                  <button
                    key={t.value}
                    type="button"
                    role="tab"
                    aria-selected={t.value === orderType}
                    onClick={() => onOrderTypeChange(t.value)}
                    className={cn(
                      "h-7 rounded-md text-[11px] font-medium transition-colors",
                      t.value === orderType
                        ? "bg-surface text-foreground shadow-sm"
                        : "text-muted hover:text-foreground",
                    )}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {/* One split control, like EdgeFlo / TradingView: the chosen side is filled. */}
              <div className="border-border relative grid grid-cols-2 overflow-hidden rounded-lg border">
                <SideHalf
                  side="sell"
                  price={quote?.bid}
                  active={!isBuy}
                  onClick={() => onSideChange("sell")}
                />
                <SideHalf
                  side="buy"
                  price={quote?.ask}
                  active={isBuy}
                  onClick={() => onSideChange("buy")}
                />
                {quote && (
                  <span className="border-border bg-surface text-muted tabular absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rounded border px-1.5 text-[10px]">
                    {formatQuote(quote.ask - quote.bid)}
                  </span>
                )}
              </div>
            </div>

            {orderType !== "market" && (
              <OrderTypeNote
                side={side}
                type={orderType}
                price={Number(fields.entryPrice) || undefined}
                market={quote ? (isBuy ? quote.ask : quote.bid) : undefined}
                onSwitch={onOrderTypeChange}
              />
            )}

            {/* ---- Levels ---- */}
            <Section title="Levels">
              {orderType !== "market" && (
                <PriceField
                  label={orderType === "limit" ? "Limit price" : "Stop price"}
                  value={fields.entryPrice}
                  step={step}
                  issue={issueFor("entryPrice")}
                  onChange={(v) => onFieldsChange({ entryPrice: v })}
                />
              )}
              <div className="grid grid-cols-2 gap-2">
                <PriceField
                  label="Stop loss"
                  tone="loss"
                  value={fields.stopLoss}
                  step={step}
                  hint={distance(fields.stopLoss)}
                  issue={issueFor("stopLoss")}
                  onChange={(v) => onFieldsChange({ stopLoss: v })}
                />
                <PriceField
                  label="Take profit"
                  tone="profit"
                  value={fields.takeProfit}
                  step={step}
                  hint={distance(fields.takeProfit) ?? "Optional"}
                  issue={issueFor("takeProfit")}
                  onChange={(v) => onFieldsChange({ takeProfit: v })}
                />
              </div>
              <SplitTargets
                side={side}
                entry={entry}
                stop={parseLevel(fields.stopLoss)}
                target={parseLevel(fields.takeProfit)}
                loss={ticket.lossAtStop}
                reward={ticket.rewardAtTarget}
              />
              <WrongIf />
            </Section>

            {/* ---- Size: risk in, size out ---- */}
            <Section title="Size">
              <div className="grid grid-cols-2 gap-2">
                <NumberField
                  label="Risk per trade"
                  suffix="%"
                  value={fields.riskPercent}
                  hint={`${formatMoney(ticket.riskAmount)}${limits.maxRiskPercent < 100 ? ` · max ${limits.maxRiskPercent}%` : ""}`}
                  issue={issueFor("riskPercent")}
                  onChange={(v) => onFieldsChange({ riskPercent: v })}
                />
                <div>
                  <span className="text-muted flex items-center gap-1 text-[10px] font-medium">
                    Position size
                    <InfoTip title="Position size" align="right">
                      <p>
                        How much of the coin you buy or sell, worked out <b>for you</b>:{" "}
                        <b>risk $ ÷ distance to your stop</b>.
                      </p>
                      <p>
                        Example: risk $50, stop $500 away from entry = 0.1 BTC. A wider stop gives a
                        smaller size, so the risk stays $50 either way.
                      </p>
                      <p>
                        Forex calls this the lot size (1 lot = 100,000 units). Crypto counts it in
                        coins.
                      </p>
                    </InfoTip>
                  </span>
                  <div className="bg-surface-raised tabular mt-1 flex h-8 items-center justify-between rounded-lg px-3 text-[11px] font-semibold">
                    {ticket.size > 0 ? sizeText.split(" ")[0] : "—"}
                    <span className="text-muted text-[10px] font-normal">
                      {fx ? "lots" : asset} · auto
                    </span>
                  </div>
                  <span className="text-muted tabular mt-1.5 block text-[10px]">
                    Value {formatMoney(ticket.notional)}
                  </span>
                </div>
              </div>

              {/* Leverage: changes the margin set aside, never the risk */}
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-muted flex items-center gap-1 text-[10px] font-medium">
                    Leverage
                    <InfoTip title="Leverage">
                      <p>
                        Lets you hold a position <b>bigger than your cash</b>. At 10:1, $500 of
                        margin holds a $5,000 position. Jaguar defaults crypto to 10:1, like
                        TradingView&apos;s paper trading.
                      </p>
                      <p>
                        In Jaguar it <b>doesn&apos;t change your risk</b>: the size comes from your
                        stop, so you still lose only your chosen amount at the stop. It only changes
                        how much margin is locked.
                      </p>
                      <p>
                        Careful: with high leverage it&apos;s tempting to use very tight stops,
                        which makes positions huge and the spread costs big.
                      </p>
                    </InfoTip>
                  </span>
                  <span className="text-muted tabular text-[10px]">
                    Margin{" "}
                    <span className="text-foreground font-semibold">
                      {formatMoney(ticket.margin)}
                    </span>
                  </span>
                </div>
                {challenge ? (
                  <p className="bg-surface-raised text-muted mt-1.5 rounded-lg px-3 py-2 text-[10.5px]">
                    <span className="text-foreground tabular font-semibold">
                      1:{challenge.leverage}
                    </span>{" "}
                    set by {challenge.firm} for this challenge.
                  </p>
                ) : (
                  <div
                    role="radiogroup"
                    aria-label="Leverage"
                    className="bg-surface-raised mt-1.5 grid grid-cols-5 rounded-lg p-1"
                  >
                    {leverageOptions(symbol).map((l) => (
                      <button
                        key={l}
                        type="button"
                        role="radio"
                        aria-checked={l === leverage}
                        onClick={() => onLeverageChange(l)}
                        className={cn(
                          "tabular h-6 rounded-md text-[11px] font-medium transition-colors",
                          l === leverage
                            ? "bg-surface text-foreground shadow-sm"
                            : "text-muted hover:text-foreground",
                        )}
                      >
                        {l}:1
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </Section>

            {/* ---- Result ---- */}
            <Section title="Risk : reward">
              <RiskRewardBar ticket={ticket} />
              <div className="text-muted flex justify-between text-[10px]">
                <span className="flex items-center gap-1">
                  {challenge
                    ? `Spread + ${challenge.firm} commission`
                    : "Spread cost (no commission)"}
                  <InfoTip title="Trading costs" align="right">
                    {challenge && (
                      <p>
                        <b>In this challenge:</b> {challenge.firm} charges commission of{" "}
                        {challenge.commission}, for opening and closing together (half when you
                        open, half when you close). Jaguar charges it the same way here, so your
                        results match.
                      </p>
                    )}
                    <p>
                      Jaguar works like a broker <b>Standard account</b> (e.g. Exness Standard): no
                      commission. Your cost is the <b>spread</b>, the gap between the buy (ask) and
                      sell (bid) price, about 0.03% on crypto. You buy at the ask and close at the
                      bid.
                    </p>
                    <p>
                      <b>Swap (overnight fee):</b> like real brokers, Jaguar charges a small fee on
                      every position still open at the daily rollover: <b>00:00 UTC</b> on crypto
                      (0.04% of the position value per night) and <b>5pm New York time</b> on forex
                      and gold (about 0.006%), where Wednesday&apos;s counts three times to cover
                      the weekend. It builds up on the trade (shown in its P&amp;L and the Swap
                      column) and is settled when you close. Close before the rollover to avoid it.
                    </p>
                  </InfoTip>
                </span>
                <span className="tabular">−{formatMoney(ticket.estimatedFees)}</span>
              </div>
              <div className="text-muted flex justify-between text-[10px]">
                <span>Overnight swap (if held past {fx ? "5pm New York" : "00:00 UTC"})</span>
                <span className="tabular">
                  −{formatMoney(ticket.notional * swapRate(symbol))} / night
                </span>
              </div>
            </Section>

            <TradeExplainer
              ticket={ticket}
              entry={entry}
              stopLoss={parseLevel(fields.stopLoss)}
              takeProfit={parseLevel(fields.takeProfit)}
              riskPercent={parseLevel(fields.riskPercent)}
              balance={balance}
              leverage={leverage}
              side={side}
              orderType={orderType}
              asset={asset}
            />

            {generalIssues.length > 0 && (
              <ul className="space-y-2">
                {generalIssues.map((issue) => (
                  <li key={issue.message}>
                    <IssueNote
                      issue={issue}
                      onFix={({ leverage: lev, ...patch }) => {
                        if (lev) onLeverageChange(Number(lev));
                        onFieldsChange(patch);
                      }}
                    />
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* ---- Place (always visible at the bottom) ---- */}
          <div className="border-border shrink-0 border-t p-3">
            {locked && (
              <p className="bg-loss/10 text-loss mb-3 flex gap-1.5 rounded-md px-2.5 py-2 text-[10px] leading-snug">
                <OctagonX className="mt-px size-3.5 shrink-0" />
                {locked}
              </p>
            )}
            {!locked && riskSet === false && (
              <p className="text-brand-ink mb-2 text-center text-[10px]">
                Set your risk management above to start trading.
              </p>
            )}
            {!locked && riskSet !== false && !challenge && <PlanPlaceHint />}
            {/* The comeback plan's risk, while it runs (after a blown account). */}
            {!locked && riskSet !== false && (
              <ComebackNote
                riskPercent={parseLevel(fields.riskPercent)}
                onRiskPercent={(pct) => onFieldsChange({ riskPercent: String(pct) })}
              />
            )}
            {/* Sizing up right after a loss: in challenges too, where one such trade ends it. */}
            {!locked && riskSet !== false && ticket.ok && (
              <SizeUpNote
                riskUsd={ticket.lossAtStop}
                riskPercent={parseLevel(fields.riskPercent)}
                onRiskPercent={(pct) => onFieldsChange({ riskPercent: String(pct) })}
              />
            )}
            {!locked && riskSet !== false && !challenge && ticket.ok && (
              <MirrorNote riskUsd={ticket.lossAtStop} />
            )}
            {!locked && !challenge && <SecondOpinion symbol={symbol} side={side} />}
            <button
              type="button"
              disabled={!ticket.ok || Boolean(locked) || riskSet === false || classBlocked}
              onClick={onPlace}
              className={cn(
                "flex min-h-10 w-full flex-col items-center justify-center rounded-lg px-3 py-1.5 text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40",
                isBuy ? "bg-profit" : "bg-loss",
              )}
            >
              <span className="text-[11px] font-semibold">
                {orderType === "market" ? "Place" : `Place ${orderType}`} {side.toUpperCase()} order
              </span>
              {ticket.ok && entry && (
                <span className="tabular text-[10px] opacity-90">
                  {sizeText} @ {orderType === "market" ? "market" : formatQuote(entry)}
                </span>
              )}
            </button>
          </div>
        </>
      )}
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="border-border space-y-2.5 border-t pt-3">
      <h3 className="text-muted text-[10px] font-semibold tracking-[0.12em] uppercase">{title}</h3>
      {children}
    </section>
  );
}

/** Inline error / warning, linked to its field with aria-describedby. */
function IssueNote({
  issue,
  id,
  onFix,
}: {
  issue: TicketIssue;
  id?: string;
  /** Applies a one-click fix (new field values) offered with the issue. */
  onFix?: (patch: Partial<TicketFields> & { leverage?: string }) => void;
}) {
  const Icon = issue.level === "error" ? OctagonX : AlertTriangle;
  return (
    <div
      id={id}
      className={cn(
        "rounded-md px-2.5 py-1.5 text-[10px] leading-snug",
        issue.level === "error" ? "bg-loss/10 text-loss" : "bg-brand/10 text-brand-ink",
      )}
    >
      <p className="flex gap-1.5">
        <Icon className="mt-px size-3.5 shrink-0" />
        {issue.message}
      </p>
      {onFix && issue.fixes && issue.fixes.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5 pl-5">
          {issue.fixes.map((fix) => (
            <button
              key={fix.label}
              type="button"
              onClick={() => onFix(fix.patch)}
              className="bg-surface text-foreground hover:bg-surface-raised rounded-md border border-current/30 px-2 py-1 text-[10px] font-semibold"
            >
              {fix.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Label + boxed input + hint or inline issue. Shared by the price and number fields. */
function FieldShell({
  label,
  tone,
  hint,
  issue,
  children,
}: {
  label: string;
  tone?: "profit" | "loss";
  hint?: string;
  issue?: TicketIssue;
  children: (ids: { describedBy?: string; invalid: boolean }) => React.ReactNode;
}) {
  const id = useId();
  const invalid = issue?.level === "error";
  return (
    <div>
      <span
        className={cn(
          "text-[10px] font-medium",
          tone === "loss" ? "text-loss" : tone === "profit" ? "text-profit" : "text-muted",
        )}
      >
        {label}
      </span>
      <div
        className={cn(
          "bg-surface mt-1 flex h-8 items-center rounded-lg border transition-colors",
          invalid
            ? "border-loss"
            : "border-border focus-within:border-foreground/40 hover:border-foreground/25",
        )}
      >
        {children({ describedBy: issue ? id : undefined, invalid })}
      </div>
      {issue ? (
        <div className="mt-1.5">
          <IssueNote issue={issue} id={id} />
        </div>
      ) : (
        hint && <span className="text-muted tabular mt-1.5 block truncate text-[10px]">{hint}</span>
      )}
    </div>
  );
}

/** Price input with − / + steppers. */
function PriceField({
  label,
  value,
  step,
  hint,
  issue,
  tone,
  onChange,
}: {
  label: string;
  value: string;
  step: number;
  hint?: string;
  issue?: TicketIssue;
  tone?: "profit" | "loss";
  onChange: (value: string) => void;
}) {
  const nudge = (dir: 1 | -1) => {
    const n = Number(value);
    if (!(n > 0)) return;
    const next = n + dir * step;
    onChange(next.toFixed(priceDecimals(next)));
  };
  const stepper = "text-muted hover:text-foreground grid h-full w-8 shrink-0 place-items-center";
  return (
    <FieldShell label={label} tone={tone} hint={hint} issue={issue}>
      {({ describedBy, invalid }) => (
        <>
          <button
            type="button"
            onClick={() => nudge(-1)}
            aria-label={`Lower ${label}`}
            className={stepper}
          >
            <Minus className="size-3.5" />
          </button>
          <input
            inputMode="decimal"
            value={value}
            onChange={(e) => onChange(e.target.value.replace(/,/g, ""))}
            aria-label={label}
            aria-invalid={invalid}
            aria-describedby={describedBy}
            className="tabular w-full min-w-0 bg-transparent text-center text-[11px] outline-none"
          />
          <button
            type="button"
            onClick={() => nudge(1)}
            aria-label={`Raise ${label}`}
            className={stepper}
          >
            <Plus className="size-3.5" />
          </button>
        </>
      )}
    </FieldShell>
  );
}

/** Plain number input with a unit suffix (e.g. risk %). */
function NumberField({
  label,
  suffix,
  value,
  hint,
  issue,
  onChange,
}: {
  label: string;
  suffix: string;
  value: string;
  hint?: string;
  issue?: TicketIssue;
  onChange: (value: string) => void;
}) {
  return (
    <FieldShell label={label} hint={hint} issue={issue}>
      {({ describedBy, invalid }) => (
        <div className="flex w-full items-center px-3">
          <input
            inputMode="decimal"
            value={value}
            onChange={(e) => onChange(e.target.value.replace(/,/g, "."))}
            aria-label={label}
            aria-invalid={invalid}
            aria-describedby={describedBy}
            className="tabular w-full min-w-0 bg-transparent text-[11px] outline-none"
          />
          <span className="text-muted text-[11px]">{suffix}</span>
        </div>
      )}
    </FieldShell>
  );
}

/** "1 : 2.0" with a bar split into risk (red) and reward (green), sized by $ amount. */
function RiskRewardBar({ ticket }: { ticket: Ticket }) {
  const { lossAtStop, rewardAtTarget, riskReward } = ticket;
  const local = useLocalMoney(); // your own currency too, when you have one
  const total = lossAtStop + (rewardAtTarget ?? 0);
  const riskShare = total > 0 && rewardAtTarget !== undefined ? (lossAtStop / total) * 100 : 50;

  return (
    <div>
      <div className="flex items-baseline justify-between">
        <span className="text-muted text-[10px]">Ratio</span>
        <span className="tabular text-[11.5px] font-semibold">
          {riskReward !== undefined ? `1 : ${riskReward.toFixed(1)}` : "—"}
        </span>
      </div>
      <div className="mt-1.5 flex h-9 overflow-hidden rounded-lg text-[10px] font-semibold">
        <div
          className="bg-loss/15 text-loss flex min-w-fit flex-col justify-center px-2.5"
          style={{ width: `${riskShare}%` }}
        >
          <span className="text-[10px] font-medium opacity-80">Risk</span>
          <span className="tabular">−{formatMoney(lossAtStop)}</span>
        </div>
        <div className="bg-profit/15 text-profit flex flex-1 flex-col items-end justify-center px-2.5">
          <span className="text-[10px] font-medium opacity-80">Reward</span>
          <span className="tabular">
            {rewardAtTarget !== undefined ? `+${formatMoney(rewardAtTarget)}` : "No target"}
          </span>
        </div>
      </div>
      {local && lossAtStop > 0 && (
        <p className="text-muted mt-1 flex justify-between text-[10px] tabular-nums">
          <span>≈ −{local(lossAtStop)}</span>
          {rewardAtTarget !== undefined && <span>≈ +{local(rewardAtTarget)}</span>}
        </p>
      )}
    </div>
  );
}

/** One half of the Sell | Buy split control. */
function SideHalf({
  side,
  price,
  active,
  onClick,
}: {
  side: Side;
  price: number | undefined;
  active: boolean;
  onClick: () => void;
}) {
  const buy = side === "buy";
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "flex flex-col px-3 py-1.5 transition-colors",
        buy ? "items-end text-right" : "items-start text-left",
        active
          ? buy
            ? "bg-profit text-white"
            : "bg-loss text-white"
          : "hover:bg-foreground/5 text-foreground",
      )}
    >
      <span
        className={cn(
          "text-[10px] font-semibold uppercase",
          !active && (buy ? "text-profit" : "text-loss"),
        )}
      >
        {buy ? "Buy" : "Sell"}
      </span>
      <span className="tabular text-[11.5px] font-semibold">
        {price === undefined ? "—" : formatQuote(price)}
      </span>
    </button>
  );
}

/**
 * Limit or stop, in plain English. A buy LIMIT waits for the price to drop to
 * yours (buy the dip); a buy STOP waits for it to rise to yours (buy the
 * breakout). Mirrored for sells. When the price is on the wrong side for this
 * type, say so and offer the type that fits.
 */
function OrderTypeNote({
  side,
  type,
  price,
  market,
  onSwitch,
}: {
  side: Side;
  type: "limit" | "stop";
  price: number | undefined;
  market: number | undefined;
  onSwitch: (type: OrderType) => void;
}) {
  const isBuy = side === "buy";
  const waitsForDrop = (type === "limit") === isBuy; // buy limit / sell stop
  const verb = isBuy ? "Buys" : "Sells";
  const at = price ? formatQuote(price) : "your price";
  const wrongSide = price !== undefined && market !== undefined && waitsForDrop !== price < market;
  const other = type === "limit" ? "stop" : "limit";
  return (
    <div
      className={cn(
        "rounded-lg px-3 py-2 text-[10.5px] leading-snug",
        wrongSide ? "bg-brand/10 text-brand-ink" : "bg-surface-raised text-muted",
      )}
    >
      <p>
        <b className="text-foreground font-semibold">
          {isBuy ? "Buy" : "Sell"} {type}:
        </b>{" "}
        {verb} only if the price {waitsForDrop ? "drops" : "rises"} to {at}
        {type === "limit"
          ? isBuy
            ? " (buy the dip)."
            : " (sell the bounce)."
          : isBuy
            ? " (buy the breakout)."
            : " (sell the breakdown)."}
      </p>
      {wrongSide && market !== undefined && (
        <p className="mt-1">
          Your price is {price! > market ? "above" : "below"} the market ({formatQuote(market)}), so
          a {type} would fill straight away.{" "}
          <button
            type="button"
            onClick={() => onSwitch(other)}
            className="font-semibold underline underline-offset-2"
          >
            Make it a {other}
          </button>
        </p>
      )}
      {!wrongSide && market !== undefined && (
        <p className="mt-1">
          Want to {isBuy ? "buy" : "sell"} {waitsForDrop ? "higher" : "lower"} instead? Choose{" "}
          {other === "limit" ? "Limit" : "Stop"} and set a price {waitsForDrop ? "above" : "below"}{" "}
          {formatQuote(market)}.
        </p>
      )}
    </div>
  );
}

/** The size-up warning for this order right now (shared so Mirror's note can step aside). */
function useSizeUp(riskUsd: number): SizeUpWarning | null {
  const { closed } = usePaperAccount();
  const now = useNow();
  return now ? sizeUpAfterLoss(closed, { now, riskUsd }) : null;
}

/**
 * "This is 3× the size of the trade you just lost": in plain numbers, with
 * your last trade's risk back in one click. Advice only (size-after-loss.ts).
 */
function SizeUpNote({
  riskUsd,
  riskPercent,
  onRiskPercent,
}: {
  riskUsd: number;
  riskPercent: number | undefined;
  onRiskPercent: (pct: number) => void;
}) {
  const w = useSizeUp(riskUsd);
  // Hidden for this exact warning only: a bigger size later asks again.
  const [hidden, setHidden] = useState<string | null>(null);
  const id = w ? `${w.times}|${w.minutesAgo}|${w.lostUsd}` : null;
  if (!w || hidden === id) return null;
  const back = riskPercent !== undefined ? riskPercentBack(riskPercent, w) : undefined;
  return (
    <div
      role="status"
      className="border-border bg-foreground/[0.03] mb-2.5 rounded-md border px-2.5 py-2 text-[10.5px] leading-snug"
    >
      <p className="font-semibold">
        This is {timesText(w.times)} the size of the trade you just lost.
      </p>
      <p className="text-muted mt-0.5">
        That trade lost {formatMoney(w.lostUsd)} {w.minutesAgo} min ago. This one risks{" "}
        <span className="tabular text-foreground">{formatMoney(riskUsd)}</span>, against{" "}
        <span className="tabular">{formatMoney(w.lastRiskUsd)}</span> then. Sizing up to win a loss
        back is how most accounts are blown in one afternoon.
      </p>
      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
        {back !== undefined && (
          <button
            type="button"
            onClick={() => onRiskPercent(back)}
            className="text-foreground font-semibold underline"
          >
            Back to my last size ({back}% risk)
          </button>
        )}
        <button
          type="button"
          onClick={() => setHidden(id)}
          className="text-muted hover:text-foreground underline"
        >
          I&apos;m sure
        </button>
      </div>
    </div>
  );
}

/**
 * Mirror's quiet word before an order that looks like your losing trades
 * (right after a loss, a 4th trade today, a bigger size than usual), only
 * when your own record says that kind of trade loses. Advice, never a block.
 */
function MirrorNote({ riskUsd }: { riskUsd: number }) {
  const { closed } = usePaperAccount();
  const now = useNow();
  const [hidden, setHidden] = useState<string | null>(null);
  const sizeUp = useSizeUp(riskUsd);
  const note = now ? orderNote(closed as MirrorTrade[], { now, riskUsd }) : null;
  // The size-up warning already speaks about this loss: one note, not two.
  if (!note || hidden === note || sizeUp) return null;
  return (
    <div className="border-border bg-foreground/[0.03] mb-2.5 rounded-md border px-2.5 py-2 text-[10.5px] leading-snug">
      <p className="flex gap-1.5">
        <ScanFace className="text-foreground mt-px size-3.5 shrink-0" aria-hidden />
        <span>
          <span className="font-semibold">Mirror: </span>
          {note}
        </span>
      </p>
      <button
        type="button"
        onClick={() => setHidden(note)}
        className="text-muted hover:text-foreground mt-1 ml-5 underline"
      >
        Got it
      </button>
    </div>
  );
}

/** Your own second opinion: how this market and direction, and this hour, went for you. */
function SecondOpinion({ symbol, side }: { symbol: string; side: Side }) {
  const { closed } = usePaperAccount();
  const now = useNow();
  const line = now ? secondOpinion(closed, { symbol, side, now }) : null;
  if (!line) return null;
  return <p className="text-muted mb-2.5 text-[10.5px] leading-snug">{line}</p>;
}

/** Draft of "I'm wrong if..." for the next order (cleared once it's placed). */
export const WRONG_IF_PREF = "jaguar-wrong-if-draft";

/**
 * "I'm wrong if...": one optional sentence before entering, saying what would
 * prove the idea wrong. It stays with the trade and comes back in the review.
 */
function WrongIf() {
  const [text, setText] = useLocalPref<string>(WRONG_IF_PREF, "");
  return (
    <label className="mt-3 block">
      <span className="text-muted text-[10px] font-medium">
        I&apos;m wrong if... <span className="font-normal">(optional)</span>
      </span>
      <input
        value={text}
        onChange={(e) => setText(e.target.value.slice(0, 140))}
        placeholder="e.g. price closes back above the high it swept"
        className="border-border bg-surface mt-1 h-8 w-full rounded-md border px-2.5 text-[11px]"
      />
    </label>
  );
}

/**
 * Take profit in parts: one trade, closed in pieces (half at 1R, or thirds at
 * 1R and 2R), the rest running to the take profit. Optional, remembered.
 */
function SplitTargets({
  side,
  entry,
  stop,
  target,
  loss,
  reward,
}: {
  side: Side;
  entry: number | undefined;
  stop: number | undefined;
  target: number | undefined;
  /** Dollars lost at the stop (1R) and made at the target, for the whole order. */
  loss: number;
  reward: number | undefined;
}) {
  const [plan, setPlan] = useLocalPref<string>(SPLIT_PREF, "none");
  const [be, setBe] = useLocalPref<boolean>(SPLIT_BE_PREF, true);
  const current = SPLIT_PLANS.find((p) => p.value === plan) ?? SPLIT_PLANS[0];
  return (
    <div className="mt-3">
      <span className="text-muted text-[10px] font-medium">Take profit in parts</span>
      <div className="bg-foreground/[0.05] mt-1 grid grid-cols-3 gap-0.5 rounded-md p-0.5">
        {SPLIT_PLANS.map((p) => (
          <button
            key={p.value}
            type="button"
            aria-pressed={plan === p.value}
            onClick={() => setPlan(p.value as SplitPlan)}
            className={cn(
              "rounded px-1 py-1 text-[10.5px] font-medium",
              plan === p.value ? "bg-surface text-foreground" : "text-muted hover:text-foreground",
            )}
          >
            {p.label}
          </button>
        ))}
      </div>
      <p className="text-muted mt-1 text-[10px] leading-snug">{current.hint}</p>
      {plan !== "none" && (
        <label className="mt-1 flex items-center gap-1.5 text-[10.5px]">
          <input
            type="checkbox"
            checked={be}
            onChange={(e) => setBe(e.target.checked)}
            className="accent-brand"
          />
          Move my stop to breakeven after the first part
        </label>
      )}
      {plan !== "none" && entry !== undefined && stop !== undefined && loss > 0 && (
        <SplitExample
          plan={plan as SplitPlan}
          side={side}
          entry={entry}
          stop={stop}
          target={target}
          loss={loss}
          reward={reward}
          be={be}
        />
      )}
    </div>
  );
}

const px = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: n >= 100 ? 2 : 5 });

/**
 * The split worked out on THIS order, step by step, in money: what each part
 * makes, what's left if price turns after the first part, and the same order
 * with one target, so the trade-off is plain before you press Place.
 */
function SplitExample(props: {
  plan: SplitPlan;
  side: Side;
  entry: number;
  stop: number;
  target: number | undefined;
  loss: number;
  reward: number | undefined;
  be: boolean;
}) {
  const { plan, side, entry, stop, target, loss, reward, be } = props;
  const parts = splitParts(plan, side, entry, stop, target);
  if (!parts.length)
    return (
      <p className="text-muted mt-2 text-[10.5px] leading-snug">
        Your take profit is closer than 1R, so there&apos;s no room for parts: the whole trade
        closes at your target. Move it further to use parts.
      </p>
    );
  const r = Math.abs(entry - stop);
  const made = parts.map((p) => loss * p.share * (Math.abs(p.price - entry) / r));
  const restShare = 1 - parts.reduce((a, p) => a + p.share, 0);
  const rest = reward !== undefined ? reward * restShare : undefined;
  const firstOnly = made[0];
  const pct = (x: number) => `${Math.round(x * 100)}%`;
  return (
    <details
      open
      className="bg-foreground/[0.03] border-border mt-2 rounded-md border px-2.5 py-2 text-[10.5px] leading-snug"
    >
      <summary className="cursor-pointer font-semibold">How it works with this order</summary>
      <SplitPicture side={side} entry={entry} stop={stop} parts={parts} target={target} be={be} />
      <ol className="mt-1.5 space-y-1">
        {parts.map((p, i) => (
          <li key={i}>
            <span className="font-semibold">{i + 1}.</span> Price reaches {px(p.price)} (
            {Math.round(Math.abs(p.price - entry) / r)}R): {pct(p.share)} closes,{" "}
            <span className="text-profit font-semibold">+{formatMoney(made[i])}</span> banked.
            {i === 0 && be && (
              <> Your stop moves to your entry ({px(entry)}): the rest can&apos;t lose any more.</>
            )}
          </li>
        ))}
        <li>
          <span className="font-semibold">{parts.length + 1}.</span>{" "}
          {rest !== undefined && target !== undefined ? (
            <>
              Price reaches your target ({px(target)}): the last {pct(restShare)} closes,{" "}
              <span className="text-profit font-semibold">+{formatMoney(rest)}</span>.
            </>
          ) : (
            <>The last {pct(restShare)} runs until your stop, or until you close it.</>
          )}
        </li>
      </ol>
      <p className="mt-1.5">
        {rest !== undefined && (
          <>
            All the way:{" "}
            <span className="text-profit font-semibold">
              +{formatMoney(made.reduce((a, b) => a + b, 0) + rest)}
            </span>
            , one trade in your journal.{" "}
          </>
        )}
        If price turns after part 1: you keep{" "}
        <span className="text-profit font-semibold">+{formatMoney(firstOnly)}</span>
        {be
          ? " and the rest closes at your entry (about $0)."
          : ", and the rest can still reach your stop."}
      </p>
      {reward !== undefined && (
        <p className="text-muted mt-1">
          With one target instead: <span className="text-profit">+{formatMoney(reward)}</span> if it
          gets there, but <span className="text-loss">−{formatMoney(loss)}</span> if price turns
          before it. Parts make a little less at the top, and lose much less when price turns.
        </p>
      )}
    </details>
  );
}
