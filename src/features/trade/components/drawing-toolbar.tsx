"use client";
/**
 * The narrow tool column on the left of the chart (like TradingView / EdgeFlo).
 * Small 16px icons on 32px buttons; the active tool is tinted amber.
 *
 *   Cursor · Trend line · Horizontal line · Rectangle
 *   ─────
 *   Magnet · Lock · Hide · Delete
 */
import { Eye, EyeOff, Lock, Magnet, Trash2, Unlock, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import type { DrawTool } from "./drawing-layer";

type IconType =
  LucideIcon | ((p: { className?: string; strokeWidth?: number }) => React.ReactElement);

const TOOLS: { tool: DrawTool; label: string; hint: string; icon: IconType }[] = [
  { tool: "cursor", label: "Cursor", hint: "Select, move and edit drawings", icon: CrosshairIcon },
  { tool: "trend", label: "Trend line", hint: "Click two points (or drag)", icon: TrendLineIcon },
  { tool: "hline", label: "Horizontal line", hint: "Click a price", icon: HorizontalLineIcon },
  { tool: "rect", label: "Rectangle", hint: "Click two corners (or drag)", icon: RectangleIcon },
  {
    tool: "long",
    label: "Long position",
    hint: "Click your entry: plan a buy with stop and target",
    icon: LongPositionIcon,
  },
  {
    tool: "short",
    label: "Short position",
    hint: "Click your entry: plan a sell with stop and target",
    icon: ShortPositionIcon,
  },
  {
    tool: "text",
    label: "Text",
    hint: "Click to add a note, type, Enter to save (double-click a note to edit)",
    icon: TextIcon,
  },
  {
    tool: "fib",
    label: "Fibonacci retracement",
    hint: "Click the swing start, then the swing end",
    icon: FibIcon,
  },
  {
    tool: "measure",
    label: "Measure",
    hint: "Click two points to measure price change, bars and time",
    icon: RulerIcon,
  },
];

export function DrawingToolbar({
  tool,
  onToolChange,
  magnet,
  onMagnetChange,
  locked,
  onLockedChange,
  hidden,
  onHiddenChange,
  hasSelection,
  onDelete,
}: {
  tool: DrawTool;
  onToolChange: (tool: DrawTool) => void;
  magnet: boolean;
  onMagnetChange: (on: boolean) => void;
  locked: boolean;
  onLockedChange: (on: boolean) => void;
  hidden: boolean;
  onHiddenChange: (on: boolean) => void;
  hasSelection: boolean;
  /** Deletes the selected drawing, or all drawings when nothing is selected. */
  onDelete: () => void;
}) {
  return (
    <div
      role="toolbar"
      aria-label="Drawing tools"
      aria-orientation="vertical"
      className="border-border flex w-10 shrink-0 flex-col items-center gap-0.5 border-r py-1.5"
    >
      {TOOLS.map((t) => (
        <ToolButton
          key={t.tool}
          label={`${t.label}: ${t.hint}`}
          active={tool === t.tool}
          onClick={() => onToolChange(tool === t.tool && t.tool !== "cursor" ? "cursor" : t.tool)}
        >
          <t.icon className="size-[18px]" strokeWidth={1.4} />
        </ToolButton>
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
        label={hidden ? "Show drawings" : "Hide drawings"}
        active={hidden}
        onClick={() => onHiddenChange(!hidden)}
      >
        {hidden ? (
          <EyeOff className="size-[18px]" strokeWidth={1.4} />
        ) : (
          <Eye className="size-[18px]" strokeWidth={1.4} />
        )}
      </ToolButton>
      <ToolButton
        label={hasSelection ? "Delete selected drawing (Delete key)" : "Delete all drawings"}
        onClick={onDelete}
      >
        <Trash2 className="size-[18px]" strokeWidth={1.4} />
      </ToolButton>
    </div>
  );
}

function ToolButton({
  label,
  active,
  onClick,
  children,
}: {
  label: string;
  active?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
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
