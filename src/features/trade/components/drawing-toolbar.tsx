"use client";
/**
 * The narrow tool column on the left of the chart (like TradingView / EdgeFlo).
 * Small 16px icons on 32px buttons; the active tool is tinted amber.
 *
 *   Cursor · Trend line · Horizontal line · Rectangle
 *   ─────
 *   Magnet · Lock · Hide · Delete
 */
import {
  Eye,
  EyeOff,
  Lock,
  Magnet,
  Minus,
  MousePointer2,
  Slash,
  Square,
  Trash2,
  TrendingDown,
  TrendingUp,
  Unlock,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { DrawTool } from "./drawing-layer";

const TOOLS: { tool: DrawTool; label: string; hint: string; icon: LucideIcon }[] = [
  { tool: "cursor", label: "Cursor", hint: "Select, move and edit drawings", icon: MousePointer2 },
  { tool: "trend", label: "Trend line", hint: "Click two points (or drag)", icon: Slash },
  { tool: "hline", label: "Horizontal line", hint: "Click a price", icon: Minus },
  { tool: "rect", label: "Rectangle", hint: "Click two corners (or drag)", icon: Square },
  {
    tool: "long",
    label: "Long position",
    hint: "Click your entry: plan a buy with stop and target",
    icon: TrendingUp,
  },
  {
    tool: "short",
    label: "Short position",
    hint: "Click your entry: plan a sell with stop and target",
    icon: TrendingDown,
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
          <t.icon className="size-4" strokeWidth={1.75} />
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
        <Magnet className="size-4" strokeWidth={1.75} />
      </ToolButton>
      <ToolButton
        label={locked ? "Unlock drawings" : "Lock drawings (prevents moving them by accident)"}
        active={locked}
        onClick={() => onLockedChange(!locked)}
      >
        {locked ? (
          <Lock className="size-4" strokeWidth={1.75} />
        ) : (
          <Unlock className="size-4" strokeWidth={1.75} />
        )}
      </ToolButton>
      <ToolButton
        label={hidden ? "Show drawings" : "Hide drawings"}
        active={hidden}
        onClick={() => onHiddenChange(!hidden)}
      >
        {hidden ? (
          <EyeOff className="size-4" strokeWidth={1.75} />
        ) : (
          <Eye className="size-4" strokeWidth={1.75} />
        )}
      </ToolButton>
      <ToolButton
        label={hasSelection ? "Delete selected drawing (Delete key)" : "Delete all drawings"}
        onClick={onDelete}
      >
        <Trash2 className="size-4" strokeWidth={1.75} />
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
