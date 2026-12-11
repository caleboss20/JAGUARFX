/**
 * The pictures in the challenges guide: drawn here (SVG), with real numbers,
 * so they tell exactly how a challenge works and follow the light and dark
 * themes. Green is profit (the target), red is loss (the loss limits).
 */
import { ChevronRight, Trophy } from "lucide-react";
import { cn } from "@/lib/utils";

const C = {
  text: "var(--color-foreground)",
  muted: "var(--color-muted)",
  grid: "var(--color-border)",
  profit: "var(--color-profit)",
  loss: "var(--color-loss)",
  brand: "var(--color-brand)",
};

/** From paying the fee to being paid: the whole road, each step with its number. */
export function ChallengeJourney() {
  const steps = [
    { big: "$59", title: "Pay the fee", text: "for a $10K, 2-Step account" },
    { big: "+10%", title: "Phase 1", text: "Make $1,000 inside the loss limits", tone: "profit" },
    { big: "+5%", title: "Phase 2", text: "A fresh account: make $500", tone: "profit" },
    { big: "$10K", title: "Funded", text: "Same limits, no target" },
    { big: "90%", title: "Rewards", text: "of the profit is yours", tone: "profit" },
  ];
  return (
    <figure className="border-border bg-surface-raised/40 rounded-2xl border p-5 sm:p-6">
      <ol className="flex flex-wrap items-stretch gap-2 xl:flex-nowrap">
        {steps.map((s, i) => (
          <li key={s.title} className="flex min-w-[9.5rem] flex-1 items-center gap-2">
            <div
              className={cn(
                "bg-surface flex h-full flex-1 flex-col rounded-xl border p-4",
                i === steps.length - 1 ? "border-brand" : "border-border",
              )}
            >
              <span className="text-muted text-[12px] font-medium">Step {i + 1}</span>
              <span
                className={cn(
                  "tabular mt-2 text-[28px] leading-none font-semibold tracking-tight",
                  s.tone === "profit" && "text-profit",
                )}
              >
                {s.big}
              </span>
              <span className="mt-3 text-[15px] leading-tight font-semibold">{s.title}</span>
              <span className="text-muted mt-1 text-[13px] leading-5">{s.text}</span>
            </div>
            {i < steps.length - 1 && (
              <ChevronRight className="text-muted hidden size-5 shrink-0 xl:block" aria-hidden />
            )}
          </li>
        ))}
      </ol>
      <figcaption className="text-muted mt-4 text-[13px] leading-5">
        The road at a prop firm, for example Equity Edge 2-Step Legacy on $10,000. Break a loss
        limit anywhere on it and you start again from the fee.
      </figcaption>
    </figure>
  );
}

/** Five days of a $10,000 challenge: the target, the daily limit and the max loss line. */
export function ChallengeStoryChart() {
  const W = 680;
  const H = 300;
  const left = 58;
  const right = 520;
  const top = 18;
  const bottom = 262;
  const lo = 8_900;
  const hi = 11_200;
  const y = (v: number) => top + ((hi - v) / (hi - lo)) * (bottom - top);
  const days = [
    [10_000, 9_850, 9_920, 10_080, 10_010, 10_120],
    [10_120, 10_260, 10_180, 9_980, 10_090, 10_240],
    [10_240, 10_400, 10_330, 10_520, 10_470, 10_610],
    [10_610, 10_560, 10_720, 10_680, 10_850, 10_790],
    [10_790, 10_880, 10_840, 10_960, 11_000],
  ];
  const dayW = (right - left) / 5;
  const pts: [number, number][] = [];
  days.forEach((d, i) => d.forEach((v, j) => pts.push([left + i * dayW + (j / 5) * dayW, y(v)])));
  const curve = pts
    .map(([px, py], i) => `${i ? "L" : "M"}${px.toFixed(1)} ${py.toFixed(1)}`)
    .join(" ");
  // Each day's limit: that day's starting balance minus $500.
  const dailyLimits = days.map((d) => d[0] - 500);
  const end = pts[pts.length - 1];

  return (
    <figure className="border-border bg-surface rounded-2xl border p-4 sm:p-6">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-labelledby="story-t">
        <title id="story-t">
          A $10,000 challenge over five days: the balance climbs to the $11,000 target without
          touching the daily limit or the $9,000 max loss line.
        </title>
        {/* Day columns */}
        {days.map((_, i) => (
          <g key={i}>
            {i > 0 && (
              <line
                x1={left + i * dayW}
                x2={left + i * dayW}
                y1={top}
                y2={bottom}
                stroke={C.grid}
              />
            )}
            <text
              x={left + i * dayW + dayW / 2}
              y={H - 14}
              textAnchor="middle"
              fontSize="13"
              fill={C.muted}
            >
              Day {i + 1}
            </text>
          </g>
        ))}
        {/* Price scale */}
        {[9_000, 10_000, 11_000].map((v) => (
          <text key={v} x={left - 10} y={y(v) + 4} textAnchor="end" fontSize="12" fill={C.muted}>
            ${v / 1000}K
          </text>
        ))}
        {/* Start */}
        <line
          x1={left}
          x2={right}
          y1={y(10_000)}
          y2={y(10_000)}
          stroke={C.grid}
          strokeWidth="1.5"
        />
        {/* Target */}
        <line
          x1={left}
          x2={right}
          y1={y(11_000)}
          y2={y(11_000)}
          stroke={C.profit}
          strokeWidth="2"
          strokeDasharray="6 5"
        />
        {/* Max loss: never moves on a 2-Step */}
        <line x1={left} x2={right} y1={y(9_000)} y2={y(9_000)} stroke={C.loss} strokeWidth="2" />
        {/* Daily limit: a new one each day */}
        {dailyLimits.map((v, i) => (
          <line
            key={i}
            x1={left + i * dayW + 4}
            x2={left + (i + 1) * dayW - 4}
            y1={y(v)}
            y2={y(v)}
            stroke={C.loss}
            strokeWidth="2"
            strokeDasharray="3 4"
            opacity="0.75"
          />
        ))}
        {/* The balance */}
        <path d={curve} fill="none" stroke={C.text} strokeWidth="2.25" strokeLinejoin="round" />
        <circle cx={end[0]} cy={end[1]} r="6" fill={C.profit} />
        <circle
          cx={end[0]}
          cy={end[1]}
          r="10"
          fill="none"
          stroke={C.profit}
          strokeWidth="1.5"
          opacity="0.5"
        />

        {/* Labels on the right */}
        <Label
          x={right + 14}
          y={y(11_000)}
          color={C.profit}
          title="Target $11,000"
          text="+10%: passed"
        />
        <Label
          x={right + 14}
          y={y(dailyLimits[4])}
          color={C.loss}
          title="Daily limit"
          text="day's start − $500"
        />
        <Label
          x={right + 14}
          y={y(9_000)}
          color={C.loss}
          title="Max loss $9,000"
          text="never moves (2-Step)"
        />
      </svg>
      <figcaption className="text-muted mt-3 text-[13.5px] leading-6">
        The black line is your account, open trades included. Each day gets a new red dashed limit
        $500 under where the day started; the solid red line is the total limit. On day 2 it dipped,
        still well above that day&apos;s limit. On day 5 it reached the green target with every
        trade closed: phase passed.
      </figcaption>
    </figure>
  );
}

function Label({
  x,
  y,
  color,
  title,
  text,
}: {
  x: number;
  y: number;
  color: string;
  title: string;
  text?: string;
}) {
  return (
    <g>
      <text x={x} y={text ? y - 2 : y + 4} fontSize="13" fontWeight="600" fill={color}>
        {title}
      </text>
      {text && (
        <text x={x} y={y + 14} fontSize="12" fill={C.muted}>
          {text}
        </text>
      )}
    </g>
  );
}

/** Static vs trailing max loss, side by side on the same account. */
export function StaticVsTrailing() {
  return (
    <figure className="grid gap-4 md:grid-cols-2">
      <LinePicture
        title="Static line (2-Step)"
        note="Grow to $10,500, give some back: the line stays at $9,000. Plenty of room."
        trailing={false}
      />
      <LinePicture
        title="Trailing line (1-Step)"
        note="Grow to $10,500 and the line follows up to $9,900. Falling back there fails, only $100 under the start."
        trailing
      />
    </figure>
  );
}

function LinePicture({
  title,
  note,
  trailing,
}: {
  title: string;
  note: string;
  trailing: boolean;
}) {
  const W = 320;
  const H = 190;
  const l = 12;
  const r = 308;
  const top = 14;
  const bottom = 170;
  const lo = 8_900;
  const hi = 10_700;
  const y = (v: number) => top + ((hi - v) / (hi - lo)) * (bottom - top);
  const values = [10_000, 10_150, 10_080, 10_300, 10_500, 10_380, 10_200, 10_050, 9_900];
  const x = (i: number) => l + (i / (values.length - 1)) * (r - l);
  const curve = values.map((v, i) => `${i ? "L" : "M"}${x(i)} ${y(v)}`).join(" ");
  // Trailing: 6% ($600) under the best point so far; static: $9,000 always.
  let best = 10_000;
  const line = values.map((v) => {
    best = Math.max(best, v);
    return trailing ? best - 600 : 9_000;
  });
  const stepped = line
    .map((v, i) => (i ? `L${x(i)} ${y(line[i - 1])} L${x(i)} ${y(v)}` : `M${x(0)} ${y(v)}`))
    .join(" ");
  const failed = trailing;
  return (
    <div className="border-border bg-surface rounded-2xl border p-4 sm:p-5">
      <p className="text-[15px] font-semibold">{title}</p>
      <svg viewBox={`0 0 ${W} ${H}`} className="mt-2 h-auto w-full" aria-hidden>
        <line x1={l} x2={r} y1={y(10_000)} y2={y(10_000)} stroke={C.grid} strokeWidth="1.5" />
        <path
          d={`${stepped} L${r} ${y(line[line.length - 1])}`}
          fill="none"
          stroke={C.loss}
          strokeWidth="2"
        />
        <path d={curve} fill="none" stroke={C.text} strokeWidth="2.25" strokeLinejoin="round" />
        <circle cx={x(values.length - 1)} cy={y(9_900)} r="6" fill={failed ? C.loss : C.text} />
        <text x={l} y={y(10_000) - 6} fontSize="11.5" fill={C.muted}>
          start $10K
        </text>
        <text
          x={r}
          y={y(line[line.length - 1]) + 18}
          textAnchor="end"
          fontSize="11.5"
          fontWeight="600"
          fill={C.loss}
        >
          {failed ? "touched: challenge failed" : "max loss $9,000"}
        </text>
      </svg>
      <p className="text-muted mt-2 text-[13.5px] leading-6">{note}</p>
    </div>
  );
}

/** Funded: what the reward split means on real numbers. */
export function RewardPicture() {
  return (
    <figure className="border-border bg-surface flex flex-wrap items-center gap-5 rounded-2xl border p-5 sm:p-6">
      <span className="bg-brand grid size-12 shrink-0 place-items-center rounded-xl text-white">
        <Trophy className="size-6" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[15px] font-semibold">Funded: profit is split</p>
        <div className="mt-3 flex h-9 overflow-hidden rounded-lg text-[13px] font-semibold">
          <span className="bg-profit flex w-[90%] items-center px-3 text-white">You: $900</span>
          <span className="bg-surface-raised text-muted flex w-[10%] items-center justify-center">
            $100
          </span>
        </div>
        <p className="text-muted mt-2 text-[13px] leading-5">
          On $1,000 of profit with a 90% split, you keep $900 and the firm keeps $100.
        </p>
      </div>
    </figure>
  );
}
