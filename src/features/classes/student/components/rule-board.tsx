/**
 * The rules as a student needs them: each limit large, what it means in plain
 * words, and whether it must be followed or is only marked. A mentor's pages use
 * the short pills (rule-list.tsx), because they wrote the rules themselves.
 */
import { cn } from "@/lib/utils";
import { breakingText, explainRules } from "../rules-explained";
import type { TradeRules } from "../../shared/rules/trade-rules";
import { SOFT_CARD } from "../../shared/components/figures";

export function RuleBoard({
  title,
  rules,
  balance,
  now,
  zone,
}: {
  title: string;
  rules: TradeRules;
  balance: number;
  now: number;
  /** The student's own time zone, for trading hours. */
  zone: string;
}) {
  const explained = explainRules(rules, { balance, now, zone });
  if (explained.length === 0)
    return (
      <section className={cn(SOFT_CARD, "p-6")}>
        <h2 className="text-[17px] font-semibold">{title}</h2>
        <p className="text-muted mt-1 text-[14px]">Your mentor has set none.</p>
      </section>
    );
  return (
    <section className="@container">
      <h2 className="text-[17px] font-semibold">{title}</h2>
      <p className="text-muted mt-0.5 max-w-2xl text-[13.5px] leading-relaxed">
        {breakingText(rules, explained)}
      </p>
      <ul
        className={cn(
          "mt-3 grid gap-5 @lg:grid-cols-2",
          // In threes, unless that leaves one rule alone on the last row.
          explained.length % 3 !== 1 && "@3xl:grid-cols-3",
        )}
      >
        {explained.map(({ rule, limit, name, why, isStrict }) => (
          <li key={rule} className={cn(SOFT_CARD, "flex flex-col p-6")}>
            <p className="font-display tabular text-[30px] leading-tight font-semibold tracking-tight">
              {limit}
            </p>
            <p className="mt-1 text-[14.5px] font-semibold">{name}</p>
            <p className="text-muted tabular mt-1 mb-5 text-[13.5px] leading-relaxed">{why}</p>
            <p
              className={cn(
                "mt-auto self-start rounded-full px-3 py-1 text-[12px] font-medium",
                isStrict ? "bg-brand/15 text-brand-ink" : "bg-surface-raised dark:bg-surface",
              )}
            >
              {isStrict ? "Must follow" : "Marked if you break it"}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}
