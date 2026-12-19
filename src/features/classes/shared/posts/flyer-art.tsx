/**
 * The drawings on flyers and template cards. Each one shows its idea: a wick through a level and
 * back, the Asian range being swept, the two ways a week can go. Drawn here, so they are sharp at
 * every size and belong to Jaguar.
 *
 * Everything is in the flyer's own text colour. Green and red stay for real profit and loss, so a
 * rising candle is solid and a falling one is hollow. They are pictures, not real prices.
 */
import type { ReactNode } from "react";
import type { FlyerArt } from "./post";

const WIDTH = 320;
const HEIGHT = 180;
const CANDLE = 12;

/** [left, high, open, close, low], as places on the drawing: a smaller number is higher up. */
type Candle = readonly [number, number, number, number, number];

const Candles = ({ of }: { of: readonly Candle[] }) =>
  of.map(([x, high, open, close, low]) => {
    const top = Math.min(open, close);
    const bottom = Math.max(open, close);
    const isRising = close < open;
    const middle = x + CANDLE / 2;
    return (
      <g key={x} stroke="currentColor" strokeWidth={2}>
        <path d={`M${middle} ${high}V${top}M${middle} ${bottom}V${low}`} />
        <rect
          x={x}
          y={top}
          width={CANDLE}
          height={Math.max(3, bottom - top)}
          rx={1.5}
          fill={isRising ? "currentColor" : "none"}
        />
      </g>
    );
  });

const Level = ({ y, from = 0, to = WIDTH }: { y: number; from?: number; to?: number }) => (
  <path d={`M${from} ${y}H${to}`} stroke="currentColor" strokeWidth={2} strokeDasharray="5 5" />
);

const Word = ({ x, y, children }: { x: number; y: number; children: string }) => (
  <text x={x} y={y} fill="currentColor" fontSize={15} fontWeight={600}>
    {children}
  </text>
);

/** A ring around the candle the lesson is about. */
const Ring = ({ x, y, r = 20 }: { x: number; y: number; r?: number }) => (
  <circle cx={x} cy={y} r={r} fill="none" stroke="currentColor" strokeWidth={2.5} />
);

const Shade = (p: { x: number; y: number; width: number; height: number }) => (
  <rect {...p} rx={4} fill="currentColor" opacity={0.18} />
);

const DRAWINGS: Record<FlyerArt, { name: string; drawing: ReactNode }> = {
  range: {
    name: "Asian range",
    drawing: (
      <>
        <Shade x={4} y={66} width={146} height={54} />
        <Word x={12} y={60}>
          Asia
        </Word>
        <Level y={66} />
        <Level y={120} />
        <Candles
          of={[
            [12, 76, 104, 84, 110],
            [34, 72, 84, 96, 106],
            [56, 80, 96, 108, 116],
            [78, 82, 108, 90, 114],
            [100, 70, 90, 76, 98],
            [122, 72, 76, 92, 102],
            [160, 60, 92, 72, 98],
            [184, 26, 72, 80, 88],
            [208, 76, 80, 104, 110],
            [232, 98, 104, 128, 134],
            [256, 122, 128, 148, 154],
            [280, 142, 148, 164, 172],
          ]}
        />
        <Ring x={190} y={48} r={26} />
        <Word x={222} y={42}>
          London
        </Word>
      </>
    ),
  },
  close: {
    name: "Wick and close",
    drawing: (
      <>
        <Level y={74} />
        <Word x={4} y={66}>
          Your level
        </Word>
        <Candles
          of={[
            [16, 120, 150, 128, 158],
            [44, 106, 128, 114, 136],
            [72, 92, 114, 98, 122],
            [100, 30, 98, 90, 108],
            [128, 88, 90, 112, 122],
            [156, 96, 112, 104, 124],
            [184, 78, 104, 84, 110],
            [212, 42, 84, 50, 90],
            [240, 34, 50, 42, 64],
            [268, 18, 42, 26, 50],
          ]}
        />
        <Ring x={106} y={56} r={25} />
        <Word x={142} y={40}>
          Wick
        </Word>
        <Word x={206} y={112}>
          Close
        </Word>
      </>
    ),
  },
  cover: {
    name: "Covered number",
    drawing: (
      <>
        <rect x={4} y={8} width={128} height={44} rx={22} fill="currentColor" opacity={0.18} />
        {[28, 48, 68, 88, 108].map((x) => (
          <circle key={x} cx={x} cy={30} r={5} fill="currentColor" />
        ))}
        <Candles
          of={[
            [20, 112, 150, 122, 160],
            [50, 104, 122, 134, 144],
            [80, 96, 134, 104, 142],
            [110, 86, 104, 92, 116],
            [140, 84, 92, 108, 120],
            [170, 70, 108, 80, 114],
            [200, 56, 80, 64, 90],
            [230, 54, 64, 76, 88],
            [260, 34, 76, 42, 82],
            [290, 18, 42, 26, 52],
          ]}
        />
      </>
    ),
  },
  pause: {
    name: "Pause",
    drawing: (
      <>
        <Candles
          of={[
            [12, 20, 48, 30, 56],
            [40, 24, 30, 58, 66],
            [68, 50, 58, 88, 98],
            [96, 80, 88, 126, 136],
          ]}
        />
        <Level y={126} from={118} />
        <rect x={188} y={40} width={16} height={62} rx={4} fill="currentColor" />
        <rect x={220} y={40} width={16} height={62} rx={4} fill="currentColor" />
        <Ring x={212} y={71} r={54} />
      </>
    ),
  },
  risk: {
    name: "Stop and target",
    drawing: (
      <>
        <Shade x={132} y={14} width={184} height={92} />
        <rect
          x={133}
          y={107}
          width={182}
          height={44}
          rx={4}
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          opacity={0.6}
        />
        <Level y={106} />
        <Word x={260} y={32}>
          Target
        </Word>
        <Word x={260} y={98}>
          Entry
        </Word>
        <Word x={260} y={142}>
          Stop
        </Word>
        <Candles
          of={[
            [14, 60, 72, 92, 104],
            [42, 84, 92, 118, 130],
            [70, 108, 118, 134, 146],
            [98, 102, 134, 110, 142],
            [140, 84, 110, 92, 120],
            [168, 70, 92, 78, 102],
            [196, 44, 78, 52, 86],
            [224, 22, 52, 30, 60],
          ]}
        />
      </>
    ),
  },
  news: {
    name: "News",
    drawing: (
      <>
        <path d="M196 0V180" stroke="currentColor" strokeWidth={2} strokeDasharray="5 5" />
        <Word x={206} y={16}>
          News
        </Word>
        <Candles
          of={[
            [12, 84, 98, 90, 104],
            [40, 86, 90, 100, 106],
            [68, 88, 100, 94, 108],
            [96, 86, 94, 102, 108],
            [124, 90, 102, 96, 108],
            [152, 88, 96, 100, 106],
            [190, 10, 100, 70, 172],
            [222, 40, 70, 124, 150],
            [250, 62, 124, 82, 138],
            [278, 70, 82, 96, 112],
          ]}
        />
      </>
    ),
  },
  review: {
    name: "The week, day by day",
    drawing: (
      <>
        {(
          [
            ["Mon", 92, true],
            ["Tue", 56, false],
            ["Wed", 112, true],
            ["Thu", 74, true],
            ["Fri", 40, false],
          ] as const
        ).map(([day, height, isKept], i) => (
          <g key={day}>
            <rect
              x={14 + i * 62}
              y={146 - height}
              width={38}
              height={height}
              rx={5}
              fill={isKept ? "currentColor" : "none"}
              stroke="currentColor"
              strokeWidth={2}
            />
            <Word x={18 + i * 62} y={168}>
              {day}
            </Word>
          </g>
        ))}
      </>
    ),
  },
  climb: {
    name: "The climb",
    drawing: (
      <>
        <circle cx={282} cy={42} r={22} fill="currentColor" opacity={0.9} />
        <path d="M0 180L86 84l40 38 74-84 120 142z" fill="currentColor" opacity={0.22} />
        <path
          d="M16 170l52-34 34 10 34-38 30 4 32-52"
          fill="none"
          stroke="currentColor"
          strokeWidth={4}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeDasharray="1 11"
        />
        <path d="M200 38V8l24 9-24 9" fill="currentColor" stroke="currentColor" strokeWidth={2.5} />
      </>
    ),
  },
  page: {
    name: "A page to fill in",
    drawing: (
      <g transform="rotate(-4 160 100)">
        <Shade x={70} y={14} width={180} height={176} />
        {[40, 72, 104, 136, 168].map((y, i) => (
          <g key={y} stroke="currentColor" strokeLinecap="round">
            <path d={`M90 ${y}h${[34, 46, 28, 40, 32][i]}`} strokeWidth={6} />
            <path d={`M150 ${y + 3}h80`} strokeWidth={2} opacity={0.6} />
          </g>
        ))}
        <path
          d="M154 36c8-10 12 6 20-3s12 6 22-3M154 68c10-9 14 6 24-3s10 4 16-2"
          fill="none"
          stroke="currentColor"
          strokeWidth={2.5}
          strokeLinecap="round"
        />
      </g>
    ),
  },
  paths: {
    name: "Two ways it can go",
    drawing: (
      <>
        <Level y={44} from={150} />
        <Level y={136} from={150} />
        <Candles
          of={[
            [12, 92, 136, 100, 146],
            [38, 74, 100, 84, 110],
            [64, 78, 84, 106, 116],
            [90, 88, 106, 96, 122],
            [116, 78, 96, 86, 104],
          ]}
        />
        <path
          d="M138 88c40-4 50-44 104-60m0 0l-16-2m16 2l-9 13M138 92c40 4 50 44 104 60m0 0l-16 2m16-2l-9-13"
          fill="none"
          stroke="currentColor"
          strokeWidth={3}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <Word x={248} y={18}>
          If it holds
        </Word>
        <Word x={248} y={172}>
          If it fails
        </Word>
      </>
    ),
  },
};

export const artName = (art: FlyerArt) => DRAWINGS[art].name;

/** Decoration: the words beside it say the same, so a screen reader skips it. */
export function FlyerDrawing({ art, className }: { art: FlyerArt; className?: string }) {
  return (
    <svg aria-hidden viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className={className}>
      {DRAWINGS[art].drawing}
    </svg>
  );
}
