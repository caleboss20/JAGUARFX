"use client";
/**
 * The narrow tool column on the left of the chart, grouped like TradingView:
 *
 *   Cursor | Lines ▸ | Fibonacci ▸ | Shapes ▸ | Text ▸ | Forecasting ▸ | Measurers ▸
 *   ─────
 *   Magnet · Lock · Hide · Delete
 *
 * Each group button uses the tool it currently shows. The small ▸ on its edge
 * (or a right-click) opens a panel beside it listing the group's tools by
 * name; picking one makes it the group's shown tool. Small 18px thin icons on
 * 32px buttons; the active group is tinted amber.
 */
import {
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  Lock,
  Magnet,
  PenLine,
  Search,
  Smile,
  Star,
  Trash2,
  Unlock,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { toolOf, type ChartTool, type VelaOnlyTool } from "@/features/charting/vela-drawings";
import { KEEP_DRAWING_SHORTCUT, shortcutLabel } from "../chart-shortcuts";
import type { Drawing } from "../drawings-store";

type IconType =
  LucideIcon | ((p: { className?: string; strokeWidth?: number }) => React.ReactElement);

/** Cursor styles from the cursor menu (like TradingView's Cross / Dot / Arrow). */
export type CursorStyle = "cross" | "dot" | "arrow" | "demo";

/**
 * `section`: heading this tool sits under in the panel (like TradingView's
 * FORECASTING / MEASURERS). `cursorStyle`: for cursor-menu entries.
 */
type ToolDef = {
  tool: ChartTool;
  label: string;
  hint: string;
  icon: IconType;
  section?: string;
  /** A one-off action (the bin, wiping pen strokes) instead of a drawing tool. */
  action?: "delete" | "wipe-pen";
  cursorStyle?: CursorStyle;
};
const keyOf = (t: ToolDef) => `${t.tool}:${t.cursorStyle ?? t.action ?? ""}`;
type Group = { id: string; title: string; tools: ToolDef[] };

const OWN_GROUPS: Group[] = [
  {
    id: "cursor",
    title: "Cursor",
    tools: [
      {
        section: "Cursors",
        tool: "cursor",
        cursorStyle: "cross",
        label: "Cross",
        hint: "Crosshair lines with price and time labels",
        icon: CrosshairIcon,
      },
      {
        section: "Cursors",
        tool: "cursor",
        cursorStyle: "dot",
        label: "Dot",
        hint: "A small dot, no crosshair lines",
        icon: DotIcon,
      },
      {
        section: "Cursors",
        tool: "cursor",
        cursorStyle: "arrow",
        label: "Arrow",
        hint: "A normal pointer, no crosshair lines",
        icon: ArrowIcon,
      },
      {
        section: "Cursors",
        tool: "cursor",
        cursorStyle: "demo",
        label: "Demonstration",
        hint: "For teaching: a ring around the pointer, and every click shows on screen",
        icon: DemoIcon,
      },
      {
        section: "Eraser",
        tool: "eraser",
        label: "Eraser",
        hint: "Click a drawing to delete it",
        icon: EraserIcon,
      },
    ],
  },
  {
    id: "lines",
    title: "Lines",
    tools: [
      {
        section: "Lines",
        tool: "trend",
        label: "Trend line",
        hint: "Click two points (or drag)",
        icon: TrendLineIcon,
      },
      {
        section: "Lines",
        tool: "ray",
        label: "Ray",
        hint: "Starts at the first point and runs on forever through the second",
        icon: RayIcon,
      },
      {
        section: "Lines",
        tool: "infoline",
        label: "Info line",
        hint: "A trend line that shows the price change, % and bars between its points",
        icon: InfoLineIcon,
      },
      {
        section: "Lines",
        tool: "extended",
        label: "Extended line",
        hint: "A trend line that runs forever in both directions",
        icon: ExtendedLineIcon,
      },
      {
        section: "Lines",
        tool: "angle",
        label: "Trend angle",
        hint: "A trend line that shows how steep it is, in degrees",
        icon: AngleIcon,
      },
      {
        section: "Lines",
        tool: "hline",
        label: "Horizontal line",
        hint: "Click a price: a level across the whole chart",
        icon: HorizontalLineIcon,
      },
      {
        section: "Lines",
        tool: "hray",
        label: "Horizontal ray",
        hint: "Click a candle: a level from there to the right",
        icon: HorizontalRayIcon,
      },
      {
        section: "Lines",
        tool: "vline",
        label: "Vertical line",
        hint: "Click a time: marks a moment (news, session open)",
        icon: VerticalLineIcon,
      },
      {
        section: "Lines",
        tool: "cross",
        label: "Crossline",
        hint: "Click a point: horizontal and vertical line together",
        icon: CrossLineIcon,
      },
      {
        section: "Channels",
        tool: "channel",
        label: "Parallel channel",
        hint: "Click two points for the trend, then a third for the other side",
        icon: ChannelIcon,
      },
      {
        section: "Channels",
        tool: "regression",
        label: "Regression trend",
        hint: "Click two candles: best-fit line through the closes, with a band around it",
        icon: RegressionIcon,
      },
      {
        section: "Channels",
        tool: "flat",
        label: "Flat top/bottom",
        hint: "Click two points for the sloped side, then a third for the flat side",
        icon: FlatIcon,
      },
      {
        section: "Channels",
        tool: "disjoint",
        label: "Disjoint channel",
        hint: "Click two points, then a third: the other side mirrors the slope (a widening wedge)",
        icon: DisjointIcon,
      },
      {
        section: "Pitchforks",
        tool: "pitchfork",
        label: "Pitchfork",
        hint: "Click the pivot, then the two swings after it",
        icon: PitchforkIcon,
      },
      {
        section: "Pitchforks",
        tool: "schiff",
        label: "Schiff pitchfork",
        hint: "Like the pitchfork, but the start is moved halfway up: better for steep moves",
        icon: PitchforkIcon,
      },
      {
        section: "Pitchforks",
        tool: "mschiff",
        label: "Modified Schiff pitchfork",
        hint: "Start moved to the middle of the first swing",
        icon: PitchforkIcon,
      },
    ],
  },
  {
    id: "fib",
    title: "Fibonacci",
    tools: [
      {
        section: "Fibonacci",
        tool: "fib",
        label: "Fib retracement",
        hint: "Click the swing start, then the swing end",
        icon: FibIcon,
      },
      {
        section: "Fibonacci",
        tool: "fibext",
        label: "Trend-based fib extension",
        hint: "Click the swing start, the swing end, then the pullback: shows where the next move may reach",
        icon: FibExtIcon,
      },
      {
        section: "Fibonacci",
        tool: "fibchannel",
        label: "Fib channel",
        hint: "Click two points for the trend, then a third for the channel width",
        icon: FibChannelIcon,
      },
      {
        section: "Fibonacci",
        tool: "fibtime",
        label: "Fib time zone",
        hint: "Click two candles: lines mark when the next turn may come (1, 2, 3, 5, 8... lengths later)",
        icon: FibTimeIcon,
      },
      {
        section: "Fibonacci",
        tool: "fibfan",
        label: "Fib speed resistance fan",
        hint: "Click the swing start, then the swing end: rays show support and resistance as price moves",
        icon: FibFanIcon,
      },
      {
        section: "Fibonacci",
        tool: "fibcircle",
        label: "Fib circles",
        hint: "Click the centre, then a point for the size",
        icon: FibCircleIcon,
      },
      {
        section: "Fibonacci",
        tool: "fibarc",
        label: "Fib speed resistance arcs",
        hint: "Click the swing start, then the swing end: arcs around the end show support and resistance",
        icon: FibArcIcon,
      },
    ],
  },
  {
    id: "shapes",
    title: "Shapes",
    tools: [
      {
        section: "Brushes",
        tool: "brush",
        label: "Brush",
        hint: "Hold the mouse and draw freely",
        icon: BrushIcon,
      },
      {
        section: "Brushes",
        tool: "highlighter",
        label: "Highlighter",
        hint: "Hold the mouse and mark over candles with a see-through stroke",
        icon: HighlighterIcon,
      },
      {
        section: "Arrows",
        tool: "arrowmarker",
        label: "Arrow marker",
        hint: "Click the tail, then the tip: a bold arrow pointing at a move",
        icon: ArrowMarkerIcon,
      },
      {
        section: "Arrows",
        tool: "arrow",
        label: "Arrow",
        hint: "Click the start, then where it points",
        icon: ArrowLineIcon,
      },
      {
        section: "Arrows",
        tool: "arrowup",
        label: "Arrow mark up",
        hint: "Click a candle: green arrow (a buy idea)",
        icon: ArrowUpMarkIcon,
      },
      {
        section: "Arrows",
        tool: "arrowdown",
        label: "Arrow mark down",
        hint: "Click a candle: red arrow (a sell idea)",
        icon: ArrowDownMarkIcon,
      },
      {
        section: "Shapes",
        tool: "rect",
        label: "Rectangle",
        hint: "Click two corners (or drag)",
        icon: RectangleIcon,
      },
      {
        section: "Shapes",
        tool: "rotrect",
        label: "Rotated rectangle",
        hint: "Click two points for one side, then a third to set its width: a tilted box",
        icon: RotatedRectIcon,
      },
      {
        section: "Shapes",
        tool: "path",
        label: "Path",
        hint: "Click each corner, double-click (or Enter) to finish: ends in an arrow",
        icon: PathIcon,
      },
      {
        section: "Shapes",
        tool: "circle",
        label: "Circle",
        hint: "Click the centre, then the edge",
        icon: CircleIcon,
      },
      {
        section: "Shapes",
        tool: "ellipse",
        label: "Ellipse",
        hint: "Click two corners of the box it fits in",
        icon: EllipseIcon,
      },
      {
        section: "Shapes",
        tool: "polyline",
        label: "Polyline",
        hint: "Click each corner, double-click (or Enter) to close the shape",
        icon: PolylineIcon,
      },
      {
        section: "Shapes",
        tool: "triangle",
        label: "Triangle",
        hint: "Click three corners",
        icon: TriangleIcon,
      },
      {
        section: "Shapes",
        tool: "arc",
        label: "Arc",
        hint: "Click both ends, then a third point to set how far it bulges",
        icon: ArcIcon,
      },
      {
        section: "Shapes",
        tool: "curve",
        label: "Curve",
        hint: "Click the start and end, then a third point to bend it",
        icon: CurveIcon,
      },
    ],
  },
  {
    id: "zones",
    title: "Zones",
    tools: [
      {
        section: "Supply and demand",
        tool: "zone",
        label: "Demand zone",
        hint: "Drag over the zone: ash box that extends to the right (colour can be changed)",
        icon: ZoneIcon,
      },
      {
        section: "Supply and demand",
        tool: "supply",
        label: "Supply zone",
        hint: "Drag over the zone: faint red box that extends to the right (colour can be changed)",
        icon: SupplyZoneIcon,
      },
      {
        section: "Premium and discount",
        tool: "pd",
        label: "Premium & discount",
        hint: "Drag across a swing: splits it in half (premium above 50%, discount below)",
        icon: PremiumDiscountIcon,
      },
    ],
  },
  {
    id: "text",
    title: "Text & notes",
    tools: [
      {
        tool: "text",
        label: "Text",
        hint: "Click to add a note, type, Enter to save (double-click to edit)",
        icon: TextIcon,
      },
      {
        tool: "note",
        label: "Note",
        hint: "Click to pin a note bubble to a candle",
        icon: NoteIcon,
      },
      {
        tool: "callout",
        label: "Callout",
        hint: "Click what you're pointing at, then where the text box goes",
        icon: CalloutIcon,
      },
      {
        tool: "pricelabel",
        label: "Price label",
        hint: "Click a price: a tag showing that exact price",
        icon: PriceLabelIcon,
      },
      {
        tool: "pricenote",
        label: "Price note",
        hint: "Click a price, then where its label goes",
        icon: PriceNoteIcon,
      },
      {
        tool: "flag",
        label: "Flag mark",
        hint: "Click a candle to flag it",
        icon: FlagIcon,
      },
      {
        tool: "emoji",
        label: "Emoji sticker",
        hint: "Pick an emoji, then click the chart to stick it there",
        icon: Smile,
      },
    ],
  },
  {
    id: "patterns",
    title: "Patterns & Gann",
    tools: [
      {
        section: "Chart patterns",
        tool: "xabcd",
        label: "XABCD pattern",
        hint: "Click 5 swing points (X, A, B, C, D): shows each leg's ratio, used for harmonic patterns like the Gartley",
        icon: XabcdIcon,
      },
      {
        section: "Chart patterns",
        tool: "abcd",
        label: "ABCD pattern",
        hint: "Click 4 swing points: two matching moves with a pullback between them",
        icon: AbcdIcon,
      },
      {
        section: "Chart patterns",
        tool: "hs",
        label: "Head and shoulders",
        hint: "Click 7 points: start, left shoulder, low, head, low, right shoulder, end. The neckline joins the two lows",
        icon: HeadShouldersIcon,
      },
      {
        section: "Chart patterns",
        tool: "tripattern",
        label: "Triangle pattern",
        hint: "Click 4 swing points (high, low, high, low): the two lines show where price is being squeezed",
        icon: TrianglePatternIcon,
      },
      {
        section: "Chart patterns",
        tool: "threedrives",
        label: "Three drives pattern",
        hint: "Click 7 points: three pushes in the same direction, often near the end of a trend",
        icon: ThreeDrivesIcon,
      },
      {
        section: "Elliott waves",
        tool: "elliott5",
        label: "Elliott impulse wave (12345)",
        hint: "Click 6 points: the start, then waves 1 to 5 of a trend",
        icon: ElliottImpulseIcon,
      },
      {
        section: "Elliott waves",
        tool: "elliottabc",
        label: "Elliott correction wave (ABC)",
        hint: "Click 4 points: the start, then waves A, B and C of a pullback",
        icon: ElliottAbcIcon,
      },
      {
        section: "Elliott waves",
        tool: "elliottwxy",
        label: "Elliott double combo wave (WXY)",
        hint: "Click 4 points: the start, then waves W, X and Y",
        icon: ElliottAbcIcon,
      },
      {
        section: "Gann",
        tool: "gannbox",
        label: "Gann box",
        hint: "Drag across a move: splits price and time into 0.25, 0.382, 0.5, 0.618 and 0.75",
        icon: GannBoxIcon,
      },
      {
        section: "Gann",
        tool: "gannsquare",
        label: "Gann square",
        hint: "Drag across a move: quarters of price and time, with diagonals and arcs",
        icon: GannSquareIcon,
      },
      {
        section: "Gann",
        tool: "gannfan",
        label: "Gann fan",
        hint: "Click the start of a move, then a point on it: lines at Gann's angles (1x1, 2x1, 1x2...)",
        icon: GannFanIcon,
      },
    ],
  },
  {
    id: "forecasting",
    title: "Forecasting & measurers",
    tools: [
      {
        section: "Forecasting",
        tool: "long",
        label: "Long position",
        hint: "Click your entry: plan a buy with stop and target",
        icon: LongPositionIcon,
      },
      {
        section: "Forecasting",
        tool: "short",
        label: "Short position",
        hint: "Click your entry: plan a sell with stop and target",
        icon: ShortPositionIcon,
      },
      {
        section: "Forecasting",
        tool: "forecast",
        label: "Position forecast",
        hint: "Click where price is now, then where you think it goes: shows the move and how many bars",
        icon: ForecastIcon,
      },
      {
        section: "Forecasting",
        tool: "barspattern",
        label: "Bars pattern",
        hint: "Click the first and last candle of a move: a copy is placed after it to compare",
        icon: BarsPatternIcon,
      },
      {
        section: "Forecasting",
        tool: "ghost",
        label: "Ghost feed",
        hint: "Click a start and an end: sketches candles for the path you expect",
        icon: GhostFeedIcon,
      },
      {
        section: "Forecasting",
        tool: "sector",
        label: "Sector",
        hint: "Click the centre, then two points: a pie slice",
        icon: SectorIcon,
      },
      {
        section: "Volume-based",
        tool: "vwap",
        label: "Anchored VWAP",
        hint: "Click a candle: the average price paid since then, weighted by volume",
        icon: VwapIcon,
      },
      {
        section: "Volume-based",
        tool: "vprofile",
        label: "Fixed range volume profile",
        hint: "Click two candles: how much traded at each price between them (red line = most traded)",
        icon: VolumeProfileIcon,
      },
      {
        section: "Volume-based",
        tool: "avprofile",
        label: "Anchored volume profile",
        hint: "Click a candle: how much traded at each price from there to now",
        icon: AnchoredProfileIcon,
      },
      {
        section: "Measurers",
        tool: "pricerange",
        label: "Price range",
        hint: "Click two prices: the difference and percentage",
        icon: PriceRangeIcon,
      },
      {
        section: "Measurers",
        tool: "daterange",
        label: "Date range",
        hint: "Click two candles: how many bars and how much time",
        icon: DateRangeIcon,
      },
      {
        section: "Measurers",
        tool: "dprange",
        label: "Date and price range",
        hint: "Click two points: price change, bars and time (stays on the chart)",
        icon: DatePriceRangeIcon,
      },
      {
        section: "Measurers",
        tool: "measuredmove",
        label: "Move measurer",
        hint: "Drag over a swing to measure it, then drag the box to another high or low: it shows where the same move would end",
        icon: DatePriceRangeIcon,
      },
      {
        section: "Measurers",
        tool: "measure",
        label: "Quick measure",
        hint: "Click two points: a ruler that disappears on the next click",
        icon: RulerIcon,
      },
    ],
  },
];

/** Tools only Vela has: added to our groups when it draws the chart. */
const VELA_EXTRAS: Record<string, (Omit<ToolDef, "tool"> & { tool: VelaOnlyTool })[]> = {
  lines: [
    {
      section: "Pitchforks",
      tool: "vela:insidepitchfork",
      label: "Inside pitchfork",
      hint: "Click three swing points: a tighter pitchfork that starts inside them",
      icon: PitchforkIcon,
    },
  ],
  fib: [
    {
      section: "More Fibonacci",
      tool: "vela:fibextension",
      label: "Fib extension",
      hint: "Click the swing start, then the swing end: levels beyond the move",
      icon: FibExtIcon,
    },
    {
      section: "More Fibonacci",
      tool: "vela:fibfan",
      label: "Fib fan",
      hint: "Click the swing start, then the swing end: rays at the Fibonacci levels",
      icon: FibFanIcon,
    },
    {
      section: "More Fibonacci",
      tool: "vela:trendfibtime",
      label: "Trend-based fib time",
      hint: "Click the swing start, the swing end, then the pullback: marks when the next turn may come",
      icon: FibTimeIcon,
    },
    {
      section: "More Fibonacci",
      tool: "vela:fibwedge",
      label: "Fib wedge",
      hint: "Click the corner, then a point on each side: arcs between the two sides",
      icon: FibArcIcon,
    },
    {
      section: "More Fibonacci",
      tool: "vela:fibspiral",
      label: "Fib spiral",
      hint: "Click the centre, then a point for the size",
      icon: FibCircleIcon,
    },
  ],
  zones: [
    {
      section: "Price action",
      tool: "vela:fairvaluegap",
      label: "Fair value gap",
      hint: "Click the middle candle of three that leave a gap. It marks the gap and follows it until price fills it",
      icon: ZoneIcon,
    },
    {
      section: "Price action",
      tool: "vela:orderblock",
      label: "Order block",
      hint: "Click the last opposite candle before a strong move. It marks the block until price breaks it",
      icon: SupplyZoneIcon,
    },
    {
      section: "Price action",
      tool: "vela:liquidity",
      label: "Liquidity level",
      hint: "Click near a candle's high or low: stops often rest there. It marks when price sweeps the level",
      icon: HorizontalRayIcon,
    },
  ],
  text: [
    {
      section: "More notes",
      tool: "vela:comment",
      label: "Comment",
      hint: "Click what you're talking about, then where the speech bubble goes",
      icon: CalloutIcon,
    },
    {
      section: "More notes",
      tool: "vela:signpost",
      label: "Signpost",
      hint: "Click the price, then the height of the sign",
      icon: FlagIcon,
    },
  ],
  patterns: [
    ...(
      [
        ["gartley", "Gartley"],
        ["bat", "Bat"],
        ["butterfly", "Butterfly"],
        ["crab", "Crab"],
        ["shark", "Shark"],
        ["cypher", "Cypher"],
      ] as const
    ).map(([type, label]) => ({
      section: "Harmonic patterns",
      tool: `vela:${type}` as const,
      label: `${label} pattern`,
      hint: `Click the five swing points. A tick or cross shows if each leg fits a ${label}`,
      icon: XabcdIcon,
    })),
    ...(
      [
        ["sonic", "Sonic"],
        ["supersonic", "Supersonic"],
        ["goldensonic", "Golden sonic"],
        ["goldensupersonic", "Golden supersonic"],
      ] as const
    ).map(([type, label]) => ({
      section: "Geometry",
      tool: `vela:${type}` as const,
      label,
      hint: "Click two points for the first circle: more circles spread out from it like a sound wave",
      icon: FibCircleIcon,
    })),
    {
      section: "Geometry",
      tool: "vela:dedekind",
      label: "Dedekind tessellation",
      hint: "Click two corners: fills the box with half circles that get smaller and smaller",
      icon: FibArcIcon,
    },
  ],
  forecasting: [
    {
      section: "Measurers",
      tool: "vela:magnifier",
      label: "Magnifier",
      hint: "Drag over some candles to see them in a smaller timeframe",
      icon: Search,
    },
  ],
};
const withExtras = (g: Group): Group => ({
  ...g,
  tools: [...g.tools, ...(VELA_EXTRAS[g.id] ?? [])],
});
const GROUPS: Group[] = OWN_GROUPS.map(withExtras);

export function DrawingToolbar({
  tool,
  onToolChange,
  cursorStyle,
  onCursorStyleChange,
  magnet,
  onMagnetChange,
  keepDrawing,
  onKeepDrawingChange,
  locked,
  onLockedChange,
  hidden,
  onHiddenChange,
  hasSelection,
  onDelete,
  onWipePen,
  favorites,
  onToggleFavorite,
  favoritesShown,
  onFavoritesShownChange,
}: {
  tool: ChartTool;
  onToolChange: (tool: ChartTool) => void;
  cursorStyle: CursorStyle;
  onCursorStyleChange: (style: CursorStyle) => void;
  /** Whether the floating favourites toolbar is on the chart (the star at the bottom). */
  favoritesShown: boolean;
  onFavoritesShownChange: (on: boolean) => void;
  magnet: boolean;
  onMagnetChange: (on: boolean) => void;
  /** Keep drawing: a tool stays on after each drawing, until Esc or the cursor. */
  keepDrawing: boolean;
  onKeepDrawingChange: (on: boolean) => void;
  locked: boolean;
  onLockedChange: (on: boolean) => void;
  hidden: boolean;
  onHiddenChange: (on: boolean) => void;
  hasSelection: boolean;
  /** Deletes the selected drawing, or all drawings when nothing is selected. */
  onDelete: () => void;
  /** Clear the brush and highlighter strokes on this chart (teaching). */
  onWipePen?: () => void;
  /** Starred tools (keys), shown in the floating favourites toolbar. */
  favorites: string[];
  onToggleFavorite: (key: string) => void;
}) {
  // On a short chart the tools don't all fit: the column scrolls, and arrows
  // at the top / bottom show there's more (like TradingView).
  const scrollRef = useRef<HTMLDivElement>(null);
  const [more, setMore] = useState({ up: false, down: false });
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const update = () =>
      setMore((m) => {
        const up = el.scrollTop > 1;
        const down = el.scrollTop + el.clientHeight < el.scrollHeight - 1;
        return m.up === up && m.down === down ? m : { up, down };
      });
    const ro = new ResizeObserver(update);
    ro.observe(el);
    el.addEventListener("scroll", update, { passive: true });
    return () => {
      ro.disconnect();
      el.removeEventListener("scroll", update);
    };
  }, []);
  const scrollBy = (dy: number) => scrollRef.current?.scrollBy({ top: dy, behavior: "smooth" });

  return (
    <div
      role="toolbar"
      aria-label="Drawing tools"
      aria-orientation="vertical"
      className="border-border relative z-20 flex w-10 shrink-0 flex-col border-r"
    >
      {more.up && (
        <button
          type="button"
          onClick={() => scrollBy(-160)}
          aria-label="More tools above"
          title="More tools above"
          className="text-muted hover:text-foreground hover:bg-foreground/5 border-border grid h-6 w-full shrink-0 place-items-center border-b"
        >
          <ChevronUp className="size-4" />
        </button>
      )}
      <div
        ref={scrollRef}
        className="no-scrollbar flex min-h-0 flex-1 flex-col items-center gap-0.5 overflow-y-auto overscroll-contain py-1.5 *:shrink-0"
      >
        {GROUPS.map((g) => (
          <ToolGroup
            key={g.id}
            group={g}
            tool={tool}
            onToolChange={onToolChange}
            cursorStyle={cursorStyle}
            onCursorStyleChange={onCursorStyleChange}
            favorites={favorites}
            onToggleFavorite={onToggleFavorite}
          />
        ))}

        <span className="bg-border my-1 h-px w-5" aria-hidden />

        <ToolButton
          label={
            magnet
              ? "Magnet on: snaps to candle prices"
              : "Magnet: snap to candle open / high / low / close"
          }
          active={magnet}
          onClick={() => onMagnetChange(!magnet)}
        >
          <Magnet className="size-[18px]" strokeWidth={1.4} />
        </ToolButton>
        <ToolButton
          label={
            keepDrawing
              ? `Keep drawing on: the tool stays on after each drawing (Esc to stop, ${KEEP_DRAWING_SHORTCUT} to switch off)`
              : `Keep drawing (${KEEP_DRAWING_SHORTCUT}): draw several lines in a row without picking the tool again`
          }
          active={keepDrawing}
          onClick={() => onKeepDrawingChange(!keepDrawing)}
        >
          <PenLine className="size-[18px]" strokeWidth={1.4} />
        </ToolButton>
        <ToolButton
          label={locked ? "Unlock drawings" : "Lock drawings (prevents moving them by accident)"}
          active={locked}
          onClick={() => onLockedChange(!locked)}
        >
          {locked ? (
            <Lock className="size-[18px]" strokeWidth={1.4} />
          ) : (
            <Unlock className="size-[18px]" strokeWidth={1.4} />
          )}
        </ToolButton>
        <ToolButton
          label={`${hidden ? "Show drawings" : "Hide drawings"} (Ctrl+Alt+H)`}
          active={hidden}
          onClick={() => onHiddenChange(!hidden)}
        >
          {hidden ? (
            <EyeOff className="size-[18px]" strokeWidth={1.4} />
          ) : (
            <Eye className="size-[18px]" strokeWidth={1.4} />
          )}
        </ToolButton>
        <ToolGroup
          group={{
            ...TRASH_GROUP,
            tools: [
              {
                ...TRASH_GROUP.tools[0],
                hint: hasSelection
                  ? "Delete the selected drawing (Delete key)"
                  : "Delete all drawings",
              },
              TRASH_GROUP.tools[1],
            ],
          }}
          tool={tool}
          onToolChange={onToolChange}
          cursorStyle={cursorStyle}
          onCursorStyleChange={onCursorStyleChange}
          favorites={favorites}
          onToggleFavorite={onToggleFavorite}
          onAction={(a) => (a === "wipe-pen" ? onWipePen?.() : onDelete())}
        />

        <span className="bg-border my-1 h-px w-5" aria-hidden />
        <ToolButton
          label={
            favorites.length === 0
              ? "Favourites toolbar: star tools in the lists (the ☆ beside each one) to add them here"
              : favoritesShown
                ? "Hide favourites toolbar"
                : "Show favourites toolbar"
          }
          active={favoritesShown && favorites.length > 0}
          onClick={() => onFavoritesShownChange(!favoritesShown)}
        >
          <Star
            className="size-[18px]"
            strokeWidth={1.4}
            fill={favoritesShown && favorites.length > 0 ? "currentColor" : "none"}
          />
        </ToolButton>
      </div>
      {more.down && (
        <button
          type="button"
          onClick={() => scrollBy(160)}
          aria-label="More tools below"
          title="More tools below"
          className="text-muted hover:text-foreground hover:bg-foreground/5 border-border grid h-6 w-full shrink-0 place-items-center border-t"
        >
          <ChevronDown className="size-4" />
        </button>
      )}
    </div>
  );
}

/**
 * One group button. Click = use the tool it shows; the ▸ at its edge (or a
 * right-click) opens the panel of all tools in the group.
 */
function ToolGroup({
  group,
  tool,
  onToolChange,
  cursorStyle,
  onCursorStyleChange,
  favorites,
  onToggleFavorite,
  onAction,
}: {
  group: Group;
  tool: ChartTool;
  onToolChange: (tool: ChartTool) => void;
  cursorStyle: CursorStyle;
  onCursorStyleChange: (style: CursorStyle) => void;
  favorites: string[];
  onToggleFavorite: (key: string) => void;
  onAction?: (action: "delete" | "wipe-pen") => void;
}) {
  const [open, setOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  /** Keeps the open panel inside the window: shifted up and scrolling if it is long. */
  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const anchor = ref.current?.getBoundingClientRect();
      const panel = panelRef.current;
      if (!anchor || !panel) return;
      const margin = 8;
      // Never slide up under the page's top bar: stay inside the chart card.
      const card = ref.current?.closest("section")?.getBoundingClientRect();
      const topLimit = Math.max(margin, (card?.top ?? 0) + 4);
      const maxHeight = window.innerHeight - topLimit - margin;
      const height = Math.min(panel.scrollHeight, maxHeight);
      // Fixed to the window (the tools column scrolls and would clip it otherwise).
      const top = Math.max(topLimit, Math.min(anchor.top, window.innerHeight - margin - height));
      panel.style.maxHeight = `${maxHeight}px`;
      panel.style.top = `${top}px`;
      panel.style.left = `${anchor.right + 8}px`;
    };
    place();
    // Scrolling the tools column moves the button away: close the panel.
    const scroller = ref.current?.parentElement;
    const close = () => setOpen(false);
    window.addEventListener("resize", place);
    scroller?.addEventListener("scroll", close, { passive: true });
    return () => {
      window.removeEventListener("resize", place);
      scroller?.removeEventListener("scroll", close);
    };
  }, [open]);
  // The cursor group starts on the saved cursor style.
  const initial =
    group.tools.find((t) => t.cursorStyle && t.cursorStyle === cursorStyle) ?? group.tools[0];
  const [shownKey, setShownKey] = useState(keyOf(initial));
  const ref = useRef<HTMLDivElement>(null);
  const shown = group.tools.find((t) => keyOf(t) === shownKey) ?? group.tools[0];
  const active = group.tools.some((t) => !t.action && t.tool === tool);
  const hasPanel = group.tools.length > 0;

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("pointerdown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  function pick(t: ToolDef) {
    setShownKey(keyOf(t));
    setOpen(false);
    if (t.action) return onAction?.(t.action);
    if (t.cursorStyle) onCursorStyleChange(t.cursorStyle);
    onToolChange(t.tool);
  }

  return (
    <div ref={ref} className="group/tool relative">
      <ToolButton
        label={`${shown.label}: ${shown.hint}`}
        active={active}
        onClick={() => {
          if (shown.action) return onAction?.(shown.action);
          if (shown.cursorStyle) onCursorStyleChange(shown.cursorStyle);
          onToolChange(tool === shown.tool && shown.tool !== "cursor" ? "cursor" : shown.tool);
        }}
        onContextMenu={(e) => {
          if (!hasPanel) return;
          e.preventDefault();
          setOpen((o) => !o);
        }}
      >
        <shown.icon className="size-[18px]" strokeWidth={1.4} />
      </ToolButton>

      {hasPanel && (
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-label={`More ${group.title.toLowerCase()} tools`}
          aria-expanded={open}
          title={`${group.title} tools`}
          className={cn(
            "text-muted hover:text-foreground absolute top-1/2 -right-1 grid h-5 w-2.5 -translate-y-1/2 place-items-center transition-opacity",
            open
              ? "opacity-100"
              : "opacity-0 group-hover/tool:opacity-100 focus-visible:opacity-100",
          )}
        >
          <svg
            viewBox="0 0 6 10"
            className="h-2 w-1.5"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.4}
            aria-hidden
          >
            <path d="m1 1 4 4-4 4" />
          </svg>
        </button>
      )}

      {open && (
        <div
          ref={panelRef}
          role="menu"
          aria-label={`${group.title} tools`}
          className="border-border bg-surface animate-fade-up fixed z-50 w-[20rem] overflow-y-auto overscroll-contain rounded-xl border py-2 shadow-xl"
        >
          {group.tools.map((t, i) => {
            const section = t.section ?? group.title;
            const prev = i > 0 ? (group.tools[i - 1].section ?? group.title) : null;
            return (
              <div key={keyOf(t)}>
                {section !== prev && (
                  <p
                    className={cn(
                      "text-muted px-4 pt-1.5 pb-2 text-[10.5px] font-semibold tracking-[0.12em] uppercase",
                      i > 0 && "border-border mt-2 border-t pt-3",
                    )}
                  >
                    {section}
                  </p>
                )}
                <button
                  key={t.tool}
                  type="button"
                  role="menuitem"
                  onClick={() => pick(t)}
                  className={cn(
                    "flex min-h-10 w-full items-center gap-3.5 px-4 py-1.5 text-left text-[13px] transition-colors",
                    !t.action &&
                      t.tool === tool &&
                      (!t.cursorStyle || t.cursorStyle === cursorStyle)
                      ? "bg-brand/10 text-brand-ink"
                      : "hover:bg-foreground/5",
                  )}
                  title={t.hint}
                >
                  <t.icon className="size-[18px] shrink-0" strokeWidth={1.4} />
                  <span className="min-w-0 flex-1 truncate whitespace-nowrap">{t.label}</span>
                  {shortcutLabel(t.tool) && (
                    <kbd className="text-muted shrink-0 font-sans text-[10.5px]">
                      {shortcutLabel(t.tool)}
                    </kbd>
                  )}
                  <span
                    className="text-muted hover:text-foreground grid size-4 shrink-0 place-items-center rounded-full border border-current text-[9px] font-semibold"
                    title={t.hint}
                    aria-hidden
                  >
                    ?
                  </span>
                  <StarToggle
                    on={favorites.includes(keyOf(t))}
                    label={t.label}
                    onToggle={() => onToggleFavorite(keyOf(t))}
                  />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/** Every tool in the column, flattened (for the favourites bar). */
/** The bin, as a group so it gets the same hover arrow, panel and favourite star. */
const TRASH_GROUP: Group = {
  id: "trash",
  title: "Remove",
  tools: [
    {
      tool: "cursor",
      action: "delete",
      label: "Remove drawings",
      hint: "Deletes the selected drawing, or all drawings when none is selected",
      icon: Trash2,
    },
    {
      tool: "cursor",
      action: "wipe-pen",
      label: "Wipe pen strokes",
      hint: "Clears every brush and highlighter stroke on this chart in one click (for teaching). Your other drawings stay; Ctrl+Z brings the strokes back",
      icon: EraserIcon,
    },
  ],
};

const ALL_TOOLS: ToolDef[] = [...GROUPS, TRASH_GROUP].flatMap((g) => g.tools);

/** The icon and name of a drawing on the chart. */
export function toolOfDrawing(d: Drawing | undefined): ToolDef | undefined {
  const tool = d && toolOf(d);
  return tool && ALL_TOOLS.find((t) => t.tool === tool && !t.action);
}

/** Star at the end of a panel row: outline = not a favourite, filled black = favourite. */
function StarToggle({ on, label, onToggle }: { on: boolean; label: string; onToggle: () => void }) {
  return (
    <span
      role="button"
      tabIndex={0}
      aria-pressed={on}
      aria-label={on ? `Remove ${label} from favourites` : `Add ${label} to favourites`}
      title={on ? "Remove from favourites" : "Add to favourites"}
      onClick={(e) => {
        e.stopPropagation();
        onToggle();
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          e.stopPropagation();
          onToggle();
        }
      }}
      className={cn(
        "grid size-6 place-items-center rounded transition-colors",
        on ? "text-foreground" : "text-muted/60 hover:text-foreground",
      )}
    >
      <svg viewBox="0 0 24 24" className="size-4" aria-hidden>
        <path
          d="m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z"
          fill={on ? "currentColor" : "none"}
          stroke="currentColor"
          strokeWidth={1.3}
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
}

/**
 * Floating favourites toolbar over the chart (like TradingView's): a drag
 * handle and the starred tools. Shown only when there are favourites; drag it
 * anywhere by the handle, the position is remembered.
 */
export function FavoritesBar({
  favorites,
  tool,
  cursorStyle,
  onPick,
  position,
  onMove,
  onClose,
}: {
  favorites: string[];
  tool: ChartTool;
  cursorStyle: CursorStyle;
  onPick: (t: {
    tool: ChartTool;
    cursorStyle?: CursorStyle;
    action?: "delete" | "wipe-pen";
  }) => void;
  /** Top-left in px within the chart area, or null for the default (top centre). */
  position: { x: number; y: number } | null;
  onMove: (p: { x: number; y: number }) => void;
  /** × : hide the bar (the star at the bottom of the tool column brings it back). */
  onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const tools = ALL_TOOLS.filter((t) => favorites.includes(keyOf(t)));
  if (tools.length === 0) return null;

  function startDrag(e: React.PointerEvent) {
    const el = ref.current;
    const parent = el?.parentElement;
    if (!el || !parent) return;
    e.preventDefault();
    e.stopPropagation();
    const box = el.getBoundingClientRect();
    const area = parent.getBoundingClientRect();
    const dx = e.clientX - box.left;
    const dy = e.clientY - box.top;
    const move = (ev: PointerEvent) =>
      onMove({
        x: Math.min(area.width - box.width, Math.max(0, ev.clientX - area.left - dx)),
        y: Math.min(area.height - box.height, Math.max(0, ev.clientY - area.top - dy)),
      });
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  }

  return (
    <div
      ref={ref}
      role="toolbar"
      aria-label="Favourite drawing tools"
      className="border-border bg-surface absolute z-20 flex items-center gap-0.5 rounded-lg border p-1 shadow-lg"
      style={
        position
          ? { left: position.x, top: position.y }
          : { left: "50%", top: 8, transform: "translateX(-50%)" }
      }
      onPointerDown={(e) => e.stopPropagation()}
    >
      <span
        onPointerDown={startDrag}
        title="Drag to move"
        className="text-muted grid h-8 w-4 cursor-grab place-items-center active:cursor-grabbing"
        aria-hidden
      >
        <svg viewBox="0 0 6 14" className="h-3.5 w-1.5" fill="currentColor">
          <circle cx="1.5" cy="2" r="1" />
          <circle cx="4.5" cy="2" r="1" />
          <circle cx="1.5" cy="7" r="1" />
          <circle cx="4.5" cy="7" r="1" />
          <circle cx="1.5" cy="12" r="1" />
          <circle cx="4.5" cy="12" r="1" />
        </svg>
      </span>
      {tools.map((t) => (
        <ToolButton
          key={keyOf(t)}
          label={`${t.label}: ${t.hint}`}
          active={!t.action && t.tool === tool && (!t.cursorStyle || t.cursorStyle === cursorStyle)}
          onClick={() => onPick(t)}
        >
          <t.icon className="size-[18px]" strokeWidth={1.4} />
        </ToolButton>
      ))}
      <span className="bg-border mx-0.5 h-5 w-px" aria-hidden />
      <button
        type="button"
        onClick={onClose}
        aria-label="Hide favourites toolbar"
        title="Hide this toolbar (the ☆ at the bottom of the tool column shows it again)"
        className="text-muted hover:text-loss hover:bg-loss/10 grid size-7 place-items-center rounded-md transition-colors"
      >
        <svg
          viewBox="0 0 24 24"
          className="size-3.5"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.8}
          strokeLinecap="round"
          aria-hidden
        >
          <path d="M6 6l12 12M18 6 6 18" />
        </svg>
      </button>
    </div>
  );
}

function ToolButton({
  label,
  active,
  onClick,
  onContextMenu,
  children,
}: {
  label: string;
  active?: boolean;
  onClick: () => void;
  onContextMenu?: (e: React.MouseEvent) => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      onContextMenu={onContextMenu}
      aria-label={label}
      aria-pressed={active}
      title={label}
      className={cn(
        "grid size-8 place-items-center rounded-md transition-colors",
        active
          ? "bg-brand/15 text-brand-ink"
          : "text-muted hover:text-foreground hover:bg-foreground/5",
      )}
    >
      {children}
    </button>
  );
}

/**
 * Position-tool icons in TradingView's style: a box split by the entry line,
 * with a small arrow in the target half (up for long, down for short).
 */
function LongPositionIcon({ className, strokeWidth = 1.4 }: IconProps) {
  // TradingView's long position icon: target / entry / stop lines, dots on the
  // left of entry and stop, and an "L" in the target band.
  return (
    <svg {...iconBase(strokeWidth)} className={className}>
      <path d="M5 5h16M8 13h13M8 19h13" />
      <circle cx="5.5" cy="13" r="1.6" />
      <circle cx="5.5" cy="19" r="1.6" />
      <text
        x="13"
        y="11"
        fontSize="7"
        fontWeight="600"
        textAnchor="middle"
        fill="currentColor"
        stroke="none"
        fontFamily="inherit"
      >
        L
      </text>
    </svg>
  );
}

function ShortPositionIcon({ className, strokeWidth = 1.4 }: IconProps) {
  // TradingView's short position icon: same three lines with an "S" in the target band.
  return (
    <svg {...iconBase(strokeWidth)} className={className}>
      <path d="M8 5h13M8 11h13M5 19h16" />
      <circle cx="5.5" cy="5" r="1.6" />
      <circle cx="5.5" cy="11" r="1.6" />
      <text
        x="13"
        y="17"
        fontSize="7"
        fontWeight="600"
        textAnchor="middle"
        fill="currentColor"
        stroke="none"
        fontFamily="inherit"
      >
        S
      </text>
    </svg>
  );
}

/*
 * Drawing-tool icons in TradingView's style: thin 1.4px outlines on a 24px
 * grid, with small hollow dots marking the points you click.
 */
type IconProps = { className?: string; strokeWidth?: number };
const iconBase = (strokeWidth = 1.4) => ({
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
});

function CrosshairIcon({ className, strokeWidth }: IconProps) {
  return (
    <svg {...iconBase(strokeWidth)} className={className}>
      <path d="M12 3v7M12 14v7M3 12h7M14 12h7" />
    </svg>
  );
}

function TrendLineIcon({ className, strokeWidth }: IconProps) {
  return (
    <svg {...iconBase(strokeWidth)} className={className}>
      <path d="M7.4 16.6 16.6 7.4" />
      <circle cx="5.5" cy="18.5" r="2" />
      <circle cx="18.5" cy="5.5" r="2" />
    </svg>
  );
}

function HorizontalLineIcon({ className, strokeWidth }: IconProps) {
  return (
    <svg {...iconBase(strokeWidth)} className={className}>
      <path d="M3 12h7M14 12h7" />
      <circle cx="12" cy="12" r="2" />
    </svg>
  );
}

function RectangleIcon({ className, strokeWidth }: IconProps) {
  return (
    <svg {...iconBase(strokeWidth)} className={className}>
      <path d="M7.5 5h11.5v11.5M16.5 19H5V7.5" />
      <circle cx="5" cy="5" r="2" />
      <circle cx="19" cy="19" r="2" />
    </svg>
  );
}

function RulerIcon({ className, strokeWidth }: IconProps) {
  return (
    <svg {...iconBase(strokeWidth)} className={className}>
      <path d="M3.5 16.5 16.5 3.5l4 4-13 13z" />
      <path d="m7 13 2 2M10 10l1.5 1.5M13 7l2 2" />
    </svg>
  );
}

function FibIcon({ className, strokeWidth }: IconProps) {
  // TradingView's Fib retracement icon: stacked level lines crossed by a dotted swing line.
  return (
    <svg {...iconBase(strokeWidth)} className={className}>
      <path d="M3 4h18M3 9h18M3 14h18M3 20h18" />
      <path d="M6 20 18 4" strokeDasharray="1.5 2.5" />
    </svg>
  );
}

function TextIcon({ className, strokeWidth }: IconProps) {
  return (
    <svg {...iconBase(strokeWidth)} className={className}>
      <path d="M5 5h14M12 5v14M9.5 19h5" />
    </svg>
  );
}

function SupplyZoneIcon({ className, strokeWidth }: IconProps) {
  // Same box as the demand zone, tinted red.
  return (
    <svg {...iconBase(strokeWidth)} className={className}>
      <path d="M4 8h17M4 16h17M4 8v8" />
      <rect x="4" y="8" width="17" height="8" fill="#f23645" fillOpacity="0.35" stroke="none" />
    </svg>
  );
}

function ZoneIcon({ className, strokeWidth }: IconProps) {
  // A filled box running off to the right: a zone that extends forward.
  return (
    <svg {...iconBase(strokeWidth)} className={className}>
      <path d="M4 8h17M4 16h17M4 8v8" />
      <rect
        x="4"
        y="8"
        width="17"
        height="8"
        fill="currentColor"
        fillOpacity="0.25"
        stroke="none"
      />
    </svg>
  );
}

function PremiumDiscountIcon({ className, strokeWidth }: IconProps) {
  // Range split in half: top (premium), dashed middle (equilibrium), bottom (discount).
  return (
    <svg {...iconBase(strokeWidth)} className={className}>
      <rect x="4" y="4" width="16" height="16" rx="1" />
      <path d="M4 12h16" strokeDasharray="2 2" />
      <path d="M7 8h4M7 16h4" />
    </svg>
  );
}

function DemoIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden fill="none" stroke="currentColor">
      <circle cx="12" cy="12" r="8" strokeWidth="1.4" />
      <path d="M10 8.5v7l5.5-3.5z" fill="currentColor" stroke="none" />
    </svg>
  );
}

function DotIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden>
      <circle cx="12" cy="12" r="2.5" fill="currentColor" />
    </svg>
  );
}

function ArrowIcon({ className, strokeWidth }: IconProps) {
  return (
    <svg {...iconBase(strokeWidth)} className={className}>
      <path d="m6 4 12.5 7.5-5.5 1.5 3.5 6-2 1.2-3.5-6.2-4 3.8z" />
    </svg>
  );
}

function EraserIcon({ className, strokeWidth }: IconProps) {
  return (
    <svg {...iconBase(strokeWidth)} className={className}>
      <path d="m15 4 6 6-9.5 9.5H6L3 16.5z" />
      <path d="M9 10l6 6M10.5 19.5H21" />
    </svg>
  );
}

function RayIcon({ className, strokeWidth }: IconProps) {
  return (
    <svg {...iconBase(strokeWidth)} className={className}>
      <path d="M7 17 21 3" />
      <circle cx="5.5" cy="18.5" r="2" />
      <circle cx="12" cy="12" r="2" />
    </svg>
  );
}

function InfoLineIcon({ className, strokeWidth }: IconProps) {
  return (
    <svg {...iconBase(strokeWidth)} className={className}>
      <path d="M6.5 17.5 15 9" />
      <circle cx="5" cy="19" r="1.8" />
      <circle cx="16.5" cy="7.5" r="1.8" />
      <rect x="14" y="14" width="7" height="5" rx="1" />
    </svg>
  );
}

function ExtendedLineIcon({ className, strokeWidth }: IconProps) {
  return (
    <svg {...iconBase(strokeWidth)} className={className}>
      <path d="M3 21 21 3" />
      <circle cx="8.5" cy="15.5" r="2" />
      <circle cx="15.5" cy="8.5" r="2" />
    </svg>
  );
}

function AngleIcon({ className, strokeWidth }: IconProps) {
  return (
    <svg {...iconBase(strokeWidth)} className={className}>
      <path d="M4 19h16M4 19 18 6" />
      <path d="M10 19a6 6 0 0 0-1.6-4.2" />
    </svg>
  );
}

function HorizontalRayIcon({ className, strokeWidth }: IconProps) {
  return (
    <svg {...iconBase(strokeWidth)} className={className}>
      <circle cx="5" cy="12" r="2" />
      <path d="M7 12h14" />
    </svg>
  );
}

function VerticalLineIcon({ className, strokeWidth }: IconProps) {
  return (
    <svg {...iconBase(strokeWidth)} className={className}>
      <path d="M12 3v7M12 14v7" />
      <circle cx="12" cy="12" r="2" />
    </svg>
  );
}

function CrossLineIcon({ className, strokeWidth }: IconProps) {
  return (
    <svg {...iconBase(strokeWidth)} className={className}>
      <path d="M12 3v7M12 14v7M3 12h7M14 12h7" />
      <circle cx="12" cy="12" r="2" />
    </svg>
  );
}

function ChannelIcon({ className, strokeWidth }: IconProps) {
  return (
    <svg {...iconBase(strokeWidth)} className={className}>
      <path d="M3 14 15 4M9 20 21 10" />
      <circle cx="3.5" cy="13.5" r="1.6" />
      <circle cx="15" cy="4.5" r="1.6" />
    </svg>
  );
}

function RegressionIcon({ className, strokeWidth }: IconProps) {
  return (
    <svg {...iconBase(strokeWidth)} className={className}>
      <path d="M3 13 21 5M3 19 21 11" />
      <path d="M3 16 21 8" strokeDasharray="2 2" />
    </svg>
  );
}

function FlatIcon({ className, strokeWidth }: IconProps) {
  return (
    <svg {...iconBase(strokeWidth)} className={className}>
      <path d="M3 18 21 8M3 5h18" />
      <circle cx="4" cy="17.5" r="1.6" />
    </svg>
  );
}

function DisjointIcon({ className, strokeWidth }: IconProps) {
  return (
    <svg {...iconBase(strokeWidth)} className={className}>
      <path d="M3 10 21 4M3 14 21 20" />
      <circle cx="3.5" cy="10" r="1.6" />
    </svg>
  );
}

function PitchforkIcon({ className, strokeWidth }: IconProps) {
  return (
    <svg {...iconBase(strokeWidth)} className={className}>
      <path d="M3 20 12 12M12 12 21 4M8 8l5 5M14 6l7-2M16 16l5-6" />
      <circle cx="3.5" cy="19.5" r="1.6" />
    </svg>
  );
}

function FibExtIcon({ className, strokeWidth }: IconProps) {
  return (
    <svg {...iconBase(strokeWidth)} className={className}>
      <path d="M12 4h9M12 9h9M12 14h9" />
      <path d="M3 20 7 8l5 6" strokeDasharray="1.5 2.5" />
    </svg>
  );
}

function FibChannelIcon({ className, strokeWidth }: IconProps) {
  return (
    <svg {...iconBase(strokeWidth)} className={className}>
      <path d="M3 12 21 4M3 16 21 8M3 20 21 12" />
    </svg>
  );
}

function FibTimeIcon({ className, strokeWidth }: IconProps) {
  return (
    <svg {...iconBase(strokeWidth)} className={className}>
      <path d="M3 3v18M6 3v18M9 3v18M13 3v18M20 3v18" />
    </svg>
  );
}

function FibFanIcon({ className, strokeWidth }: IconProps) {
  return (
    <svg {...iconBase(strokeWidth)} className={className}>
      <path d="M3 21 21 3M3 21l18-8M3 21l18-3M3 21h18" />
    </svg>
  );
}

function FibCircleIcon({ className, strokeWidth }: IconProps) {
  return (
    <svg {...iconBase(strokeWidth)} className={className}>
      <circle cx="12" cy="12" r="3" />
      <circle cx="12" cy="12" r="6" />
      <circle cx="12" cy="12" r="9" />
    </svg>
  );
}

function FibArcIcon({ className, strokeWidth }: IconProps) {
  return (
    <svg {...iconBase(strokeWidth)} className={className}>
      <path d="M8 6a4 4 0 0 0 8 0M5 6a7 7 0 0 0 14 0M2 6a10 10 0 0 0 20 0" />
    </svg>
  );
}

function ForecastIcon({ className, strokeWidth }: IconProps) {
  return (
    <svg {...iconBase(strokeWidth)} className={className}>
      <path d="M4 18 19 6" strokeDasharray="3 2" />
      <path d="m14 6h5v5" />
      <circle cx="4" cy="18" r="1.6" />
    </svg>
  );
}

function BarsPatternIcon({ className, strokeWidth }: IconProps) {
  return (
    <svg {...iconBase(strokeWidth)} className={className}>
      <path d="M5 4v16M10 7v10M15 5v12M20 8v9" />
      <path d="M3.5 8h3v6h-3zM8.5 10h3v4h-3zM13.5 8h3v5h-3zM18.5 11h3v3h-3z" />
    </svg>
  );
}

function GhostFeedIcon({ className, strokeWidth }: IconProps) {
  return (
    <svg {...iconBase(strokeWidth)} className={className}>
      <path d="M5 13v6M10 9v7M15 6v7M20 3v6" strokeDasharray="2 1.5" />
      <path d="M4 14h2v3H4zM9 10h2v4H9zM14 7h2v4h-2zM19 4h2v3h-2z" />
    </svg>
  );
}

function SectorIcon({ className, strokeWidth }: IconProps) {
  return (
    <svg {...iconBase(strokeWidth)} className={className}>
      <path d="M4 20 4 6a14 14 0 0 1 14 14z" />
    </svg>
  );
}

function VwapIcon({ className, strokeWidth }: IconProps) {
  return (
    <svg {...iconBase(strokeWidth)} className={className}>
      <path d="M7 4v16M12 7v10M17 5v12" />
      <path d="M3 17c4-1 6-6 9-7s5 1 9-4" />
    </svg>
  );
}

function VolumeProfileIcon({ className, strokeWidth }: IconProps) {
  return (
    <svg {...iconBase(strokeWidth)} className={className}>
      <path d="M4 3v18M20 3v18M4 6h5M4 10h9M4 14h6M4 18h3" />
    </svg>
  );
}

function AnchoredProfileIcon({ className, strokeWidth }: IconProps) {
  return (
    <svg {...iconBase(strokeWidth)} className={className}>
      <path d="M8 3v18M8 6h5M8 10h11M8 14h7M8 18h4" />
      <circle cx="4" cy="12" r="1.6" />
      <path d="M5.6 12H8" />
    </svg>
  );
}

function PriceRangeIcon({ className, strokeWidth }: IconProps) {
  return (
    <svg {...iconBase(strokeWidth)} className={className}>
      <path d="M6 4h12M6 20h12M12 5v14M9 8l3-3 3 3M9 16l3 3 3-3" />
    </svg>
  );
}

function DateRangeIcon({ className, strokeWidth }: IconProps) {
  return (
    <svg {...iconBase(strokeWidth)} className={className}>
      <path d="M4 6v12M20 6v12M5 12h14M8 9l-3 3 3 3M16 9l3 3-3 3" />
    </svg>
  );
}

function DatePriceRangeIcon({ className, strokeWidth }: IconProps) {
  return (
    <svg {...iconBase(strokeWidth)} className={className}>
      <rect x="4" y="4" width="16" height="16" rx="1" />
      <path d="M12 7v10M7 12h10" />
    </svg>
  );
}

function BrushIcon({ className, strokeWidth }: IconProps) {
  return (
    <svg {...iconBase(strokeWidth)} className={className}>
      <path d="M3 17c3 0 3-4 6-4s2 5 5 5 4-8 7-10" />
    </svg>
  );
}

function HighlighterIcon({ className, strokeWidth }: IconProps) {
  return (
    <svg {...iconBase(strokeWidth)} className={className}>
      <path d="m14 4 6 6-8 8H6v-6z" />
      <path d="M4 21h8" />
    </svg>
  );
}

function ArrowLineIcon({ className, strokeWidth }: IconProps) {
  return (
    <svg {...iconBase(strokeWidth)} className={className}>
      <path d="M4 20 20 4M12 4h8v8" />
    </svg>
  );
}

function ArrowUpMarkIcon({ className, strokeWidth }: IconProps) {
  return (
    <svg {...iconBase(strokeWidth)} className={className}>
      <path d="m12 4-6 7h4v8h4v-8h4z" />
    </svg>
  );
}

function ArrowDownMarkIcon({ className, strokeWidth }: IconProps) {
  return (
    <svg {...iconBase(strokeWidth)} className={className}>
      <path d="m12 20-6-7h4V5h4v8h4z" />
    </svg>
  );
}

function CircleIcon({ className, strokeWidth }: IconProps) {
  return (
    <svg {...iconBase(strokeWidth)} className={className}>
      <circle cx="12" cy="12" r="8" />
      <circle cx="12" cy="12" r="1" />
    </svg>
  );
}

function EllipseIcon({ className, strokeWidth }: IconProps) {
  return (
    <svg {...iconBase(strokeWidth)} className={className}>
      <ellipse cx="12" cy="12" rx="9" ry="5.5" />
    </svg>
  );
}

function TriangleIcon({ className, strokeWidth }: IconProps) {
  return (
    <svg {...iconBase(strokeWidth)} className={className}>
      <path d="M12 4 21 19H3z" />
    </svg>
  );
}

function PathIcon({ className, strokeWidth }: IconProps) {
  return (
    <svg {...iconBase(strokeWidth)} className={className}>
      <path d="M3 18 9 9l5 6 6-9M16 6h4v4" />
    </svg>
  );
}

function ArrowMarkerIcon({ className, strokeWidth }: IconProps) {
  return (
    <svg {...iconBase(strokeWidth)} className={className}>
      <path d="M4 20 13 11l-2-2 9-5-5 9-2-2z" />
    </svg>
  );
}

function RotatedRectIcon({ className, strokeWidth }: IconProps) {
  return (
    <svg {...iconBase(strokeWidth)} className={className}>
      <path d="M12 3 21 12 12 21 3 12z" />
    </svg>
  );
}

function PolylineIcon({ className, strokeWidth }: IconProps) {
  return (
    <svg {...iconBase(strokeWidth)} className={className}>
      <path d="M5 8 11 4l8 5-3 10H7z" />
    </svg>
  );
}

function ArcIcon({ className, strokeWidth }: IconProps) {
  return (
    <svg {...iconBase(strokeWidth)} className={className}>
      <path d="M4 18C4 8 20 8 20 18" />
      <path d="M4 18h16" strokeDasharray="2 2" />
    </svg>
  );
}

function CurveIcon({ className, strokeWidth }: IconProps) {
  return (
    <svg {...iconBase(strokeWidth)} className={className}>
      <path d="M3 19C6 5 18 5 21 19" />
    </svg>
  );
}

function NoteIcon({ className, strokeWidth }: IconProps) {
  return (
    <svg {...iconBase(strokeWidth)} className={className}>
      <path d="M4 4h16v11H9l-5 5z" />
      <path d="M8 8h8M8 11h5" />
    </svg>
  );
}

function CalloutIcon({ className, strokeWidth }: IconProps) {
  return (
    <svg {...iconBase(strokeWidth)} className={className}>
      <rect x="9" y="3" width="12" height="8" rx="1.5" />
      <path d="M11 11 4 20" />
      <circle cx="4" cy="20" r="1" />
    </svg>
  );
}

function PriceLabelIcon({ className, strokeWidth }: IconProps) {
  return (
    <svg {...iconBase(strokeWidth)} className={className}>
      <path d="M4 8h12l4 4-4 4H4z" />
      <path d="M8 12h5" />
    </svg>
  );
}

function PriceNoteIcon({ className, strokeWidth }: IconProps) {
  return (
    <svg {...iconBase(strokeWidth)} className={className}>
      <circle cx="5" cy="18" r="1.6" />
      <path d="M6 17 12 9" />
      <rect x="11" y="4" width="10" height="6" rx="1" />
    </svg>
  );
}

function FlagIcon({ className, strokeWidth }: IconProps) {
  return (
    <svg {...iconBase(strokeWidth)} className={className}>
      <path d="M6 21V4h11l-3 4 3 4H6" />
    </svg>
  );
}

function XabcdIcon({ className, strokeWidth }: IconProps) {
  return (
    <svg {...iconBase(strokeWidth)} className={className}>
      <path d="M2 18 7 5l4 9 5-7 6 12" />
      <path d="M2 18 11 14M11 14 22 19" strokeDasharray="2 2" />
    </svg>
  );
}

function AbcdIcon({ className, strokeWidth }: IconProps) {
  return (
    <svg {...iconBase(strokeWidth)} className={className}>
      <path d="M3 19 9 6l5 8 7-11" />
      <path d="M3 19 14 14M9 6l12-3" strokeDasharray="2 2" />
    </svg>
  );
}

function HeadShouldersIcon({ className, strokeWidth }: IconProps) {
  return (
    <svg {...iconBase(strokeWidth)} className={className}>
      <path d="M1 19 5 10l3 5 4-11 4 11 3-5 4 9" />
      <path d="M2 15h20" strokeDasharray="2 2" />
    </svg>
  );
}

function TrianglePatternIcon({ className, strokeWidth }: IconProps) {
  return (
    <svg {...iconBase(strokeWidth)} className={className}>
      <path d="M2 4 22 11M2 20l20-7" />
      <path d="M3 5 7 18l5-11 4 8" />
    </svg>
  );
}

function ThreeDrivesIcon({ className, strokeWidth }: IconProps) {
  return (
    <svg {...iconBase(strokeWidth)} className={className}>
      <path d="M2 20 6 14l3 3 4-8 3 3 6-9" />
    </svg>
  );
}

function ElliottImpulseIcon({ className, strokeWidth }: IconProps) {
  return (
    <svg {...iconBase(strokeWidth)} className={className}>
      <path d="M2 20 6 13l3 4 5-11 3 5 5-8" />
      <circle cx="6" cy="13" r="1.2" />
      <circle cx="14" cy="6" r="1.2" />
      <circle cx="22" cy="3" r="1.2" />
    </svg>
  );
}

function ElliottAbcIcon({ className, strokeWidth }: IconProps) {
  return (
    <svg {...iconBase(strokeWidth)} className={className}>
      <path d="M3 4 9 16l5-6 7 11" />
      <circle cx="9" cy="16" r="1.2" />
      <circle cx="14" cy="10" r="1.2" />
    </svg>
  );
}

function GannBoxIcon({ className, strokeWidth }: IconProps) {
  return (
    <svg {...iconBase(strokeWidth)} className={className}>
      <rect x="3" y="3" width="18" height="18" rx="1" />
      <path d="M9 3v18M15 3v18M3 9h18M3 15h18" strokeOpacity={0.6} />
      <path d="M3 21 21 3" />
    </svg>
  );
}

function GannSquareIcon({ className, strokeWidth }: IconProps) {
  return (
    <svg {...iconBase(strokeWidth)} className={className}>
      <rect x="3" y="3" width="18" height="18" rx="1" />
      <path d="M3 21 21 3M3 3l18 18" strokeOpacity={0.6} />
      <path d="M12 21a9 9 0 0 0-9-9" />
    </svg>
  );
}

function GannFanIcon({ className, strokeWidth }: IconProps) {
  return (
    <svg {...iconBase(strokeWidth)} className={className}>
      <path d="M3 21 9 3M3 21 21 3M3 21l18-6M3 21h18" />
    </svg>
  );
}
