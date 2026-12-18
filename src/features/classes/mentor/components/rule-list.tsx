/** The rules that are on, each in its own pill, so a mentor sees them at a glance. */
import { rulesText, type TradeRules } from "../../shared/rules/trade-rules";

export function RuleList({ rules }: { rules: TradeRules }) {
  const lines = rulesText(rules);
  return (
    // Spans, not a list: on the dashboard this sits inside a link.
    <span className="flex flex-wrap items-center gap-1.5">
      <span className="mr-1 text-[13px] font-semibold">Rules</span>
      {lines.length === 0 && <span className="text-muted text-[13px]">None set</span>}
      {lines.map((line) => (
        <span
          key={line}
          className="border-border bg-surface tabular inline-block rounded-full border px-3 py-1 text-[12.5px] first-letter:uppercase"
        >
          {line}
        </span>
      ))}
    </span>
  );
}
