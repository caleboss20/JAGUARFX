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
import { Eye, EyeOff, Lock, Magnet, Trash2, Unlock, type LucideIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import type { DrawTool } from "./drawing-layer";

type IconType =
  LucideIcon | ((p: { className?: string; strokeWidth?: number }) => React.ReactElement);

/** `section`: heading this tool sits under in the panel (like TradingView's FORECASTING / MEASURERS). */
type ToolDef = { tool: DrawTool; label: string; hint: string; icon: IconType; section?: string };
type Group = { id: string; title: string; tools: ToolDef[] };

const GROUPS: Group[] = [
  {
    id: "cursor",
    title: "Cursor",
    tools: [
      {
        tool: "cursor",
        label: "Cursor",
        hint: "Select, move and edit drawings",
        icon: CrosshairIcon,
      },
    ],
  },
  {
    id: "lines",
    title: "Lines",
    tools: [
      {
        tool: "trend",
        label: "Trend line",
        hint: "Click two points (or drag)",
        icon: TrendLineIcon,
      },
      { tool: "hline", label: "Horizontal line", hint: "Click a price", icon: HorizontalLineIcon },
    ],
  },
  {
    id: "fib",
    title: "Fibonacci",
    tools: [
      {
        tool: "fib",
        label: "Fib retracement",
        hint: "Click the swing start, then the swing end",
        icon: FibIcon,
      },
      {
        tool: "pd",
        label: "Premium & discount",
        hint: "Drag across a swing: splits it in half (premium above 50%, discount below)",
        icon: PremiumDiscountIcon,
      },
    ],
  },
  {
    id: "shapes",
    title: "Shapes",
    tools: [
      {
        tool: "rect",
        label: "Rectangle",
        hint: "Click two corners (or drag)",
        icon: RectangleIcon,
      },
      {
        tool: "zone",
        label: "Supply / demand zone",
        hint: "Drag over the zone: grey box that extends to the right",
        icon: ZoneIcon,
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
        section: "Measurers",
        tool: "measure",
        label: "Measure",
        hint: "Click two points: price change, bars and time",
        icon: RulerIcon,
      },
    ],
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
      className="border-border relative z-20 flex w-10 shrink-0 flex-col items-center gap-0.5 border-r py-1.5"
    >
      {GROUPS.map((g) => (
        <ToolGroup key={g.id} group={g} tool={tool} onToolChange={onToolChange} />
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

/**
 * One group button. Click = use the tool it shows; the ▸ at its edge (or a
 * right-click) opens the panel of all tools in the group.
 */
function ToolGroup({
  group,
  tool,
  onToolChange,
}: {
  group: Group;
  tool: DrawTool;
  onToolChange: (tool: DrawTool) => void;
}) {
  const [open, setOpen] = useState(false);
  const [shownTool, setShownTool] = useState<DrawTool>(group.tools[0].tool);
  const ref = useRef<HTMLDivElement>(null);
  const shown = group.tools.find((t) => t.tool === shownTool) ?? group.tools[0];
  const active = group.tools.some((t) => t.tool === tool);
  const hasPanel = group.id !== "cursor";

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

  function pick(t: DrawTool) {
    setShownTool(t);
    setOpen(false);
    onToolChange(t);
  }

  return (
    <div ref={ref} className="group/tool relative">
      <ToolButton
        label={`${shown.label}: ${shown.hint}`}
        active={active}
        onClick={() =>
          onToolChange(tool === shown.tool && shown.tool !== "cursor" ? "cursor" : shown.tool)
        }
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
          role="menu"
          aria-label={`${group.title} tools`}
          className="border-border bg-surface animate-fade-up absolute top-0 left-full z-50 ml-2 w-60 rounded-lg border py-1.5 shadow-xl"
        >
          {group.tools.map((t, i) => {
            const section = t.section ?? group.title;
            const prev = i > 0 ? (group.tools[i - 1].section ?? group.title) : null;
            return (
              <div key={t.tool}>
                {section !== prev && (
                  <p
                    className={cn(
                      "text-muted px-3 pt-1 pb-1.5 text-[10.5px] font-semibold tracking-[0.12em] uppercase",
                      i > 0 && "border-border mt-1.5 border-t pt-2.5",
                    )}
                  >
                    {section}
                  </p>
                )}
                <button
                  key={t.tool}
                  type="button"
                  role="menuitem"
                  onClick={() => pick(t.tool)}
                  className={cn(
                    "flex h-9 w-full items-center gap-3 px-3 text-left text-[12.5px] transition-colors",
                    t.tool === tool ? "bg-brand/10 text-brand-ink" : "hover:bg-foreground/5",
                  )}
                  title={t.hint}
                >
                  <t.icon className="size-[18px] shrink-0" strokeWidth={1.4} />
                  <span className="flex-1">{t.label}</span>
                </button>
              </div>
            );
          })}
        </div>
      )}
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
