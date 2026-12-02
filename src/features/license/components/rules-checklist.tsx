/**
 * Step 2 visual: the discipline rules the guardrails track, ticking off one
 * by one as the visitor scrolls (scroll-driven `.tick-in`, see globals.css),
 * plus the 30-day streak bar filling up (`.draw-line-x`).
 *
 * Server Component: pure HTML + CSS, no JavaScript.
 */
import { Check } from "lucide-react";

const RULES = [
  "Daily loss limit respected",
  "Max 5 trades per day",
  "No revenge trades (Tilt: calm)",
  "Every trade journaled",
] as const;

export function RulesChecklist() {
  return (
    <div className="border-border bg-background rounded-xl border p-4 text-sm">
      <ul className="space-y-2.5">
        {RULES.map((rule, i) => (
          <li key={rule} className="flex items-center gap-3">
            {/* Finished look = green filled check; the animation adds the "empty ring" start */}
            <span
              className="tick-in bg-profit border-profit grid size-5 shrink-0 place-items-center rounded-full border text-[#0a0a0b]"
              style={{ animationRange: `cover ${28 + i * 4}% cover ${31 + i * 4}%` }}
            >
              <Check className="size-3.5" strokeWidth={3} />
            </span>
            <span className="text-foreground/85">{rule}</span>
          </li>
        ))}
      </ul>

      <div className="border-border mt-4 border-t pt-3">
        <div className="flex justify-between text-xs">
          <span className="text-muted">Discipline streak</span>
          <span className="tabular font-medium">Day 30 / 30</span>
        </div>
        <div className="bg-foreground/10 mt-2 h-1.5 overflow-hidden rounded-full">
          <div
            className="draw-line-x bg-brand h-full w-full rounded-full"
            style={{ animationRange: "cover 26% cover 46%" }}
          />
        </div>
      </div>
    </div>
  );
}
