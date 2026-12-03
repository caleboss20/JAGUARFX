"use client";
/**
 * A drawing block inside a note: write and draw with a pen, like in an
 * exercise book (market structure, breakouts, HH / HL / LH / LL...).
 *
 *   [Pen] [Highlighter] [Eraser] | ● ● ● ● ● | thin  medium  thick |
 *   Paper: plain / lines / grid | ↶ Undo | Clear | + More space
 *
 * Stored in the note as <figure data-type="ink" data-strokes="[...]">, with
 * an <img> of the drawing inside so PDF and Word downloads show it.
 * The ink maths (smoothness, pressure, eraser) lives in ../ink.ts.
 *
 * Fast on purpose: the line you're drawing is painted straight into one SVG
 * path on every pointer move (no React re-render); it's saved to the note
 * when you lift the pen. A stylus is preferred over your palm: while a pen
 * touches the screen, finger touches are ignored.
 */
import { mergeAttributes, Node } from "@tiptap/core";
import { NodeViewWrapper, ReactNodeViewRenderer, type ReactNodeViewProps } from "@tiptap/react";
import { Eraser, Highlighter, PenLine, Plus, Trash2, Undo2 } from "lucide-react";
import { useRef, useState } from "react";
import { cn } from "@/lib/utils";
import {
  INK_WIDTH,
  inkSvg,
  parseStrokes,
  roundPoint,
  strokePath,
  touches,
  type InkStroke,
  type InkTool,
} from "../ink";

declare module "@tiptap/core" {
  interface Commands<ReturnType> {
    ink: { insertDrawing: () => ReturnType };
  }
}

const DEFAULT_HEIGHT = 450;

export const InkNode = Node.create({
  name: "ink",
  group: "block",
  atom: true,
  draggable: false,
  addAttributes() {
    return {
      strokes: {
        default: "[]",
        parseHTML: (el) => el.getAttribute("data-strokes") ?? "[]",
        renderHTML: (a) => ({ "data-strokes": a.strokes }),
      },
      height: {
        default: DEFAULT_HEIGHT,
        parseHTML: (el) => Number(el.getAttribute("data-height")) || DEFAULT_HEIGHT,
        renderHTML: (a) => ({ "data-height": a.height }),
      },
      paper: {
        default: "lines",
        parseHTML: (el) => el.getAttribute("data-paper") ?? "lines",
        renderHTML: (a) => ({ "data-paper": a.paper }),
      },
    };
  },
  parseHTML: () => [{ tag: 'figure[data-type="ink"]' }],
  renderHTML({ HTMLAttributes, node }) {
    const svg = inkSvg(parseStrokes(node.attrs.strokes as string), node.attrs.height as number);
    return [
      "figure",
      mergeAttributes(HTMLAttributes, { "data-type": "ink" }),
      ["img", { src: `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`, alt: "Drawing" }],
    ];
  },
  addNodeView() {
    // The drawing handles its own pointer events; the text editor leaves them alone.
    return ReactNodeViewRenderer(InkView, { stopEvent: () => true });
  },
  addCommands() {
    return {
      insertDrawing:
        () =>
        ({ commands }) =>
          commands.insertContent([{ type: this.name }, { type: "paragraph" }]),
    };
  },
});

const COLORS = [
  { name: "Black", value: "#1f2328" },
  { name: "Blue", value: "#2563eb" },
  { name: "Red", value: "#dc2626" },
  { name: "Green", value: "#16a34a" },
  { name: "Orange", value: "#ea580c" },
];
const HIGHLIGHT = "#facc15";
const SIZES = [
  { name: "Thin", value: 3 },
  { name: "Medium", value: 5 },
  { name: "Thick", value: 9 },
];
const PAPERS = [
  { name: "Plain", value: "plain" },
  { name: "Lines", value: "lines" },
  { name: "Grid", value: "grid" },
];

function InkView({ node, updateAttributes, editor }: ReactNodeViewProps) {
  const strokes = parseStrokes(node.attrs.strokes as string);
  const height = node.attrs.height as number;
  const paper = node.attrs.paper as string;
  const editable = editor.isEditable;

  const [tool, setTool] = useState<InkTool | "eraser">("pen");
  const [color, setColor] = useState(COLORS[0].value);
  const [size, setSize] = useState(SIZES[1].value);

  const svgRef = useRef<SVGSVGElement>(null);
  const liveRef = useRef<SVGPathElement>(null);
  const drawing = useRef<{ id: number; stroke: InkStroke } | null>(null);
  const penDown = useRef(false);
  const frame = useRef(0);
  const erased = useRef<InkStroke[] | null>(null);

  const save = (next: InkStroke[]) => updateAttributes({ strokes: JSON.stringify(next) });

  /** Screen position -> drawing units. */
  function toInk(e: { clientX: number; clientY: number }) {
    const r = svgRef.current!.getBoundingClientRect();
    const k = INK_WIDTH / r.width;
    return [(e.clientX - r.left) * k, (e.clientY - r.top) * k] as const;
  }

  function paintLive() {
    frame.current = 0;
    const d = drawing.current;
    if (d && liveRef.current) liveRef.current.setAttribute("d", strokePath(d.stroke, false));
  }

  function onDown(e: React.PointerEvent<SVGSVGElement>) {
    if (!editable || e.button !== 0) return;
    if (e.pointerType === "touch" && penDown.current) return; // palm while the pen writes
    if (e.pointerType === "pen") penDown.current = true;
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId); // keep drawing even past the edge
    } catch {
      /* pointer already gone: draw without capture */
    }
    const [x, y] = toInk(e);
    if (tool === "eraser") {
      erased.current = strokes.filter((s) => !touches(s, x, y, 8));
      return;
    }
    const pressure = e.pointerType === "pen";
    drawing.current = {
      id: e.pointerId,
      stroke: {
        tool,
        color: tool === "highlighter" ? HIGHLIGHT : color,
        size: tool === "highlighter" ? size * 4 : size,
        pressure,
        points: [roundPoint(x, y, pressure ? e.pressure || 0.5 : 0.5)],
      },
    };
    paintLive();
  }

  function onMove(e: React.PointerEvent<SVGSVGElement>) {
    // Every in-between position the browser recorded, not just the latest one.
    const events = e.nativeEvent.getCoalescedEvents?.() ?? [e.nativeEvent];
    const list = events.length ? events : [e.nativeEvent];
    if (tool === "eraser" && erased.current) {
      for (const ev of list) {
        const [x, y] = toInk(ev);
        erased.current = erased.current.filter((s) => !touches(s, x, y, 8));
      }
      // Show the erase straight away; it's saved when you lift.
      if (liveRef.current) liveRef.current.setAttribute("d", "");
      save(erased.current);
      return;
    }
    const d = drawing.current;
    if (!d || d.id !== e.pointerId) return;
    for (const ev of list) {
      const [x, y] = toInk(ev);
      d.stroke.points.push(roundPoint(x, y, d.stroke.pressure ? ev.pressure || 0.5 : 0.5));
    }
    if (!frame.current) frame.current = requestAnimationFrame(paintLive);
  }

  function onUp(e: React.PointerEvent<SVGSVGElement>) {
    if (e.pointerType === "pen") penDown.current = false;
    erased.current = null;
    const d = drawing.current;
    if (!d || d.id !== e.pointerId) return;
    drawing.current = null;
    cancelAnimationFrame(frame.current);
    frame.current = 0;
    liveRef.current?.setAttribute("d", "");
    // A single tap still leaves a dot.
    if (d.stroke.points.length === 1) d.stroke.points.push([...d.stroke.points[0]]);
    save([...strokes, d.stroke]);
  }

  const paperStyle: React.CSSProperties =
    paper === "lines"
      ? {
          backgroundImage:
            "repeating-linear-gradient(to bottom, transparent 0, transparent 31px, color-mix(in oklab, var(--color-brand) 22%, transparent) 31px, color-mix(in oklab, var(--color-brand) 22%, transparent) 32px)",
        }
      : paper === "grid"
        ? {
            backgroundImage:
              "linear-gradient(to right, color-mix(in oklab, var(--color-foreground) 8%, transparent) 1px, transparent 1px), linear-gradient(to bottom, color-mix(in oklab, var(--color-foreground) 8%, transparent) 1px, transparent 1px)",
            backgroundSize: "24px 24px",
          }
        : {};

  return (
    <NodeViewWrapper className="ink-block my-3" data-drag-handle={false}>
      {editable && (
        <div
          contentEditable={false}
          className="border-border bg-surface flex flex-wrap items-center gap-1 rounded-t-lg border border-b-0 px-2 py-1.5"
        >
          <ToolBtn label="Pen" on={tool === "pen"} onClick={() => setTool("pen")}>
            <PenLine />
          </ToolBtn>
          <ToolBtn
            label="Highlighter"
            on={tool === "highlighter"}
            onClick={() => setTool("highlighter")}
          >
            <Highlighter />
          </ToolBtn>
          <ToolBtn
            label="Eraser: touch a line to remove it"
            on={tool === "eraser"}
            onClick={() => setTool("eraser")}
          >
            <Eraser />
          </ToolBtn>
          <span className="bg-border mx-1 h-5 w-px" />
          {COLORS.map((c) => (
            <button
              key={c.value}
              type="button"
              title={c.name}
              aria-label={`${c.name} ink`}
              aria-pressed={color === c.value}
              onClick={() => {
                setColor(c.value);
                if (tool !== "pen") setTool("pen");
              }}
              className={cn(
                "grid size-7 place-items-center rounded-full",
                color === c.value && tool === "pen" && "ring-foreground/40 ring-2",
              )}
            >
              <span className="size-4 rounded-full" style={{ background: c.value }} />
            </button>
          ))}
          <span className="bg-border mx-1 h-5 w-px" />
          {SIZES.map((s) => (
            <button
              key={s.value}
              type="button"
              title={s.name}
              aria-label={`${s.name} pen`}
              aria-pressed={size === s.value}
              onClick={() => setSize(s.value)}
              className={cn(
                "grid size-7 place-items-center rounded-md",
                size === s.value ? "bg-brand/15" : "hover:bg-foreground/5",
              )}
            >
              <span
                className="bg-foreground rounded-full"
                style={{ width: s.value + 2, height: s.value + 2 }}
              />
            </button>
          ))}
          <span className="bg-border mx-1 h-5 w-px" />
          <select
            aria-label="Paper"
            title="Paper"
            value={paper}
            onChange={(e) => updateAttributes({ paper: e.target.value })}
            className="hover:bg-foreground/5 h-7 rounded-md bg-transparent px-1 text-[12px]"
          >
            {PAPERS.map((p) => (
              <option key={p.value} value={p.value}>
                {p.name} paper
              </option>
            ))}
          </select>
          <div className="ml-auto flex items-center gap-1">
            <ToolBtn
              label="Undo last line"
              disabled={!strokes.length}
              onClick={() => save(strokes.slice(0, -1))}
            >
              <Undo2 />
            </ToolBtn>
            <ToolBtn
              label="Clear the drawing"
              disabled={!strokes.length}
              onClick={() => window.confirm("Clear this whole drawing?") && save([])}
            >
              <Trash2 />
            </ToolBtn>
            <button
              type="button"
              onClick={() => updateAttributes({ height: height + 250 })}
              className="text-muted hover:text-foreground hover:bg-foreground/5 flex h-7 items-center gap-1 rounded-md px-2 text-[12px]"
            >
              <Plus className="size-3.5" /> More space
            </button>
          </div>
        </div>
      )}
      <svg
        ref={svgRef}
        viewBox={`0 0 ${INK_WIDTH} ${height}`}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        className={cn(
          "border-border bg-surface block w-full touch-none border select-none",
          editable ? "rounded-b-lg" : "rounded-lg",
          editable && (tool === "eraser" ? "cursor-cell" : "cursor-crosshair"),
        )}
        style={paperStyle}
      >
        {strokes.map((s, i) => (
          <path
            key={i}
            d={strokePath(s)}
            fill={s.color}
            fillOpacity={s.tool === "highlighter" ? 0.35 : 1}
          />
        ))}
        <path
          ref={liveRef}
          fill={tool === "highlighter" ? HIGHLIGHT : color}
          fillOpacity={tool === "highlighter" ? 0.35 : 1}
        />
      </svg>
    </NodeViewWrapper>
  );
}

function ToolBtn({
  label,
  on,
  disabled,
  onClick,
  children,
}: {
  label: string;
  on?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={on}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "grid size-7 place-items-center rounded-md disabled:opacity-35 [&_svg]:size-4",
        on
          ? "bg-brand/15 text-brand-ink"
          : "text-muted hover:text-foreground hover:bg-foreground/5",
      )}
    >
      {children}
    </button>
  );
}
