"use client";
/**
 * The trade rules, each with its own switch. Off shows one line; on opens the
 * box for the mentor's own value. The class form, the assignment form and the
 * levels all use this, so a rule looks and works the same everywhere.
 */
import type { ReactNode } from "react";
import type { RuleBox, RulesForm } from "../rules-form";
import { cityOf } from "../class-time";
import { SESSION_IDS, SESSIONS, type Problems, type TradeRules } from "../trade-rules";
import { Field, Group, Pill, Switch } from "./form-field";

type BoxRule = {
  key: "risk" | "reward" | "dayTrades" | "dayLoss";
  problem: keyof TradeRules;
  title: string;
  text: string;
  label: string;
  placeholder: string;
};

const RISK: BoxRule = {
  key: "risk",
  problem: "maxRiskPct",
  title: "Risk limit per trade",
  text: "The most a student can lose on one trade.",
  label: "Most to risk (% of the balance)",
  placeholder: "1",
};
const REWARD: BoxRule = {
  key: "reward",
  problem: "minReward",
  title: "Smallest reward for the risk",
  text: "The target has to be worth what they risk.",
  label: "Times the risk, at least",
  placeholder: "2",
};
const DAY_TRADES: BoxRule = {
  key: "dayTrades",
  problem: "maxTradesPerDay",
  title: "Trades in a day",
  text: "Stops overtrading.",
  label: "Most trades in a day",
  placeholder: "3",
};
const DAY_LOSS: BoxRule = {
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
  /** A level counts only trades that keep its rules, so there is nothing to switch. */
  forLevel?: boolean;
}) {
  const set = (change: Partial<RulesForm>) => onChange({ ...rules, ...change });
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
        />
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
        </li>
        {!onChart && (
          <>
            <HoursRule
              idPrefix={idPrefix}
              hours={rules.hours}
              onChange={(hours) => set({ hours })}
              timeZone={timeZone}
              problem={problems.hours}
            />
            {!forLevel && (
              <Rule
                title="Trades that break a rule still count"
                text="Switch it off and only clean trades finish an assignment."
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
      {on && children && <div className="mt-3.5">{children}</div>}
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

function HoursRule({
  idPrefix,
  hours,
  onChange,
  timeZone,
  problem,
}: {
  idPrefix: string;
  hours: RulesForm["hours"];
  onChange: (hours: RulesForm["hours"]) => void;
  timeZone: string;
  problem?: string;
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
    </Rule>
  );
}
