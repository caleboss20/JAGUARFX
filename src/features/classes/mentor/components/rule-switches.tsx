"use client";
/**
 * The trade rules, each with its own switch. Off shows one line; on opens the
 * box for the mentor's own value. The class form, the assignment form and the
 * levels all use this, so a rule looks and works the same everywhere.
 */
import type { ReactNode } from "react";
import type { RuleBox, RulesForm } from "../../shared/rules/rules-form";
import { cityOf } from "../../shared/rules/class-time";
import {
  ORDER_TYPES,
  SESSION_IDS,
  SESSIONS,
  type Problems,
  type StrictRule,
  type TradeRules,
} from "../../shared/rules/trade-rules";
import { Field, Group, Pill, Switch } from "../../shared/components/form-field";

/** A rule with a number: how its box looks and what it says. */
type BoxRule = {
  rule: StrictRule;
  key: "risk" | "reward" | "dayTrades" | "dayLoss";
  problem: keyof TradeRules;
  title: string;
  text: string;
  label: string;
  placeholder: string;
};

const RISK: BoxRule = {
  rule: "risk",
  key: "risk",
  problem: "maxRiskPct",
  title: "Risk limit per trade",
  text: "The most a student can lose on one trade.",
  label: "Most to risk (% of the balance)",
  placeholder: "1",
};
const REWARD: BoxRule = {
  rule: "reward",
  key: "reward",
  problem: "minReward",
  title: "Risk to reward",
  text: "How much they aim to win for what they risk. 2 means 1:2: risk $10 to aim for $20.",
  label: "For every 1 risked, aim for at least",
  placeholder: "2",
};
const DAY_TRADES: BoxRule = {
  rule: "tooMany",
  key: "dayTrades",
  problem: "maxTradesPerDay",
  title: "Trades in a day",
  text: "Stops overtrading.",
  label: "Most trades in a day",
  placeholder: "3",
};
const DAY_LOSS: BoxRule = {
  rule: "dayLoss",
  key: "dayLoss",
  problem: "maxDailyLossPct",
  title: "Loss in a day",
  text: "When to stop for the day. Wins that day count back.",
  label: "Most to lose (% of the balance)",
  placeholder: "3",
};

const SIDES: { label: string; side: RulesForm["side"] }[] = [
  { label: "Both", side: null },
  { label: "Buys only", side: "buy" },
  { label: "Sells only", side: "sell" },
];

/** Every rule, with the choice between a must and a mark on those that are on. */
export function RuleSwitches({
  idPrefix,
  rules,
  onChange,
  timeZone,
  problems,
  advice,
  onChart = false,
  forLevel = false,
}: {
  /** Keeps ids apart: "class", "task" or "level-0". */
  idPrefix: string;
  rules: RulesForm;
  onChange: (rules: RulesForm) => void;
  timeZone: string;
  problems: Problems<TradeRules>;
  advice: string[];
  /** One trade on a past chart: rules about days, hours and counting mean nothing there. */
  onChart?: boolean;
  /** A level only counts the trades that keep its rules: it never stops or marks one. */
  forLevel?: boolean;
}) {
  const set = (change: Partial<RulesForm>) => onChange({ ...rules, ...change });
  /** What happens when this rule is broken; the mentor's choice for each rule. */
  const strictness = (rule: StrictRule, title: string) => {
    if (forLevel) return null;
    const strict = rules.strict.includes(rule);
    const choose = (on: boolean) =>
      set({ strict: on ? [...rules.strict, rule] : rules.strict.filter((r) => r !== rule) });
    return (
      <div className="mt-3.5">
        <div role="group" aria-label={`${title}: if a student breaks it`} className="flex gap-1.5">
          <Pill on={!strict} onClick={() => strict && choose(false)}>
            Mark the trade
          </Pill>
          <Pill on={strict} onClick={() => !strict && choose(true)}>
            Must follow
          </Pill>
        </div>
        <p className="text-muted mt-1.5 text-[12.5px]">
          {strict
            ? "A trade that breaks this isn't allowed, and never counts."
            : "The student can still take the trade. You both see the mistake."}
        </p>
      </div>
    );
  };
  const boxRule = (rule: BoxRule) => {
    const box = rules[rule.key];
    const change = (next: Partial<RuleBox>) => set({ [rule.key]: { ...box, ...next } });
    return (
      <Rule
        key={rule.key}
        title={rule.title}
        text={rule.text}
        on={box.on}
        onToggle={() => change({ on: !box.on })}
      >
        <Field
          id={`${idPrefix}-${rule.key}`}
          label={rule.label}
          inputMode="decimal"
          placeholder={`For example ${rule.placeholder}`}
          value={box.value}
          onChange={(e) => change({ value: e.target.value })}
          problem={problems[rule.problem]}
          className="max-w-64"
        />
        {strictness(rule.rule, rule.title)}
      </Rule>
    );
  };

  return (
    <div>
      <ul className="divide-border border-border divide-y border-y">
        {boxRule(RISK)}
        <Rule
          title="Stop loss on every trade"
          text="Set when the trade opens. Without one, risk can't be checked."
          on={rules.stop}
          onToggle={() => set({ stop: !rules.stop })}
        >
          {strictness("noStop", "Stop loss on every trade")}
        </Rule>
        {boxRule(REWARD)}
        {!onChart && boxRule(DAY_TRADES)}
        {!onChart && boxRule(DAY_LOSS)}
        <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 py-4">
          <RuleText title="Buys or sells" text="Both, or only the direction you are teaching." />
          <div role="group" aria-label="Buys or sells" className="flex gap-1.5">
            {SIDES.map((s) => (
              <Pill key={s.label} on={rules.side === s.side} onClick={() => set({ side: s.side })}>
                {s.label}
              </Pill>
            ))}
          </div>
          {rules.side && <div className="w-full">{strictness("side", "Buys or sells")}</div>}
        </li>
        {!onChart && (
          <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 py-4">
            <RuleText
              title="Kinds of order"
              text="Limit orders teach waiting for a price. Pick one or two, or leave it on any."
            />
            <div role="group" aria-label="Kinds of order" className="flex gap-1.5">
              <Pill on={rules.orderTypes.length === 0} onClick={() => set({ orderTypes: [] })}>
                Any
              </Pill>
              {ORDER_TYPES.map((type) => {
                const on = rules.orderTypes.includes(type);
                const next = on
                  ? rules.orderTypes.filter((x) => x !== type)
                  : [...rules.orderTypes, type];
                return (
                  <Pill
                    key={type}
                    on={on}
                    // All three is the same as any.
                    onClick={() =>
                      set({ orderTypes: next.length === ORDER_TYPES.length ? [] : next })
                    }
                  >
                    {type[0].toUpperCase() + type.slice(1)}
                  </Pill>
                );
              })}
            </div>
            {rules.orderTypes.length > 0 && (
              <div className="w-full">{strictness("order", "Kinds of order")}</div>
            )}
          </li>
        )}
        {!onChart && (
          <>
            <HoursRule
              idPrefix={idPrefix}
              hours={rules.hours}
              onChange={(hours) => set({ hours })}
              timeZone={timeZone}
              problem={problems.hours}
            >
              {strictness("hours", "Trading hours")}
            </HoursRule>
            {!forLevel && (
              <Rule
                title="Marked trades still count"
                text="Switch it off and only trades that keep every rule finish an assignment."
                on={rules.countBroken}
                onToggle={() => set({ countBroken: !rules.countBroken })}
              />
            )}
          </>
        )}
      </ul>
      {advice.map((line) => (
        <p key={line} className="text-muted mt-3 text-[13px] leading-relaxed">
          {line}
        </p>
      ))}
    </div>
  );
}

function Rule({
  title,
  text,
  on,
  onToggle,
  children,
}: {
  title: string;
  text: string;
  on: boolean;
  onToggle: () => void;
  /** Shown while the rule is on. */
  children?: ReactNode;
}) {
  return (
    <li className="py-4">
      <div className="flex items-center justify-between gap-4">
        <RuleText title={title} text={text} />
        <Switch on={on} label={title} onClick={onToggle} />
      </div>
      {on && children && <div className="mt-3.5 *:first:mt-0">{children}</div>}
    </li>
  );
}

function RuleText({ title, text }: { title: string; text: string }) {
  return (
    <div>
      <p className="text-[14px] font-semibold">{title}</p>
      <p className="text-muted mt-0.5 text-[12.5px] leading-snug">{text}</p>
    </div>
  );
}

/** The big sessions to tick, and the mentor's own hours. Several can be on together. */
function HoursRule({
  idPrefix,
  hours,
  onChange,
  timeZone,
  problem,
  children,
}: {
  idPrefix: string;
  hours: RulesForm["hours"];
  onChange: (hours: RulesForm["hours"]) => void;
  timeZone: string;
  problem?: string;
  children?: ReactNode;
}) {
  const set = (change: Partial<RulesForm["hours"]>) => onChange({ ...hours, ...change });
  return (
    <Rule
      title="Trading hours"
      text="Trades should open in these hours. They can close later."
      on={hours.on}
      onToggle={() => set({ on: !hours.on })}
    >
      <Group
        id={`${idPrefix}-hours`}
        label="When can they open a trade?"
        hint="Pick more than one if you like. Asia is in Tokyo time; London and New York are in their own."
        problem={problem}
      >
        <div className="mt-2 flex flex-wrap gap-1.5">
          {SESSION_IDS.map((id) => (
            <Pill
              key={id}
              on={hours.sessions.includes(id)}
              onClick={() =>
                set({
                  sessions: hours.sessions.includes(id)
                    ? hours.sessions.filter((s) => s !== id)
                    : [...hours.sessions, id],
                })
              }
            >
              {SESSIONS[id].name} {SESSIONS[id].window.from} to {SESSIONS[id].window.to}
            </Pill>
          ))}
          <Pill on={hours.own} onClick={() => set({ own: !hours.own })}>
            My own hours
          </Pill>
        </div>
        {hours.own && (
          <div className="mt-3.5 grid max-w-md grid-cols-2 gap-3">
            <Field
              id={`${idPrefix}-from`}
              label="From"
              type="time"
              hint={`${cityOf(timeZone)} time.`}
              value={hours.from}
              onChange={(e) => set({ from: e.target.value })}
            />
            <Field
              id={`${idPrefix}-to`}
              label="To"
              type="time"
              value={hours.to}
              onChange={(e) => set({ to: e.target.value })}
            />
          </div>
        )}
      </Group>
      {children}
    </Rule>
  );
}
