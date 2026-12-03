"use client";
/**
 * A drawing block inside a note: write and draw with a pen, like in an
 * exercise book (market structure, breakouts, HH / HL / LH / LL...).
 *
 *   one small floating pill:  ⋮⋮ ✎ 🖍 ⌫ ● ↶ ›
 *   › slides out the rest:    ● ● ● ● ● | · • ● | ▢ ☰ ▦ (paper) | 🗑 ⊘
 *   Drag it anywhere by ⋮⋮; ⊘ hides it and a round pen button brings it back.
 *   Both are remembered.
 *   the page (plain, lined or grid), then "+ More space" underneath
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
import {
  ChevronRight,
  Eraser,
  EyeOff,
  GripVertical,
  MousePointerClick,
  Grid3x3,
  Highlighter,
  PenLine,
  Plus,
  Rows3,
  Square,
  Trash2,
  Undo2,
} from "lucide-react";
import { useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { useLocalPref } from "@/features/trade/use-local-pref";
import {
  INK_WIDTH,
  grownHeight,
  inkStep,
  shouldJoin,
  inkSvg,
  parseStrokes,
  roundPoint,
  strokePath,
  toInkPoint,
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
  { name: "Plain", value: "plain", icon: Square },
  { name: "Lined", value: "lines", icon: Rows3 },
  { name: "Grid", value: "grid", icon: Grid3x3 },
];

function InkView({ node, updateAttributes, editor }: ReactNodeViewProps) {
  const strokes = parseStrokes(node.attrs.strokes as string);
  const height = node.attrs.height as number;
  const paper = node.attrs.paper as string;
  const editable = editor.isEditable;

  const [tool, setTool] = useState<InkTool | "eraser">("pen");
  const [color, setColor] = useState(COLORS[0].value);
  const [size, setSize] = useState(SIZES[1].value);

  // The toolbar: where you moved it, and whether you hid it (remembered).
  const [savedPlace, setSavedPlace] = useLocalPref<string>("jaguar-ink-tools-place", "");
  const [toolsHidden, setToolsHidden] = useLocalPref<boolean>("jaguar-ink-tools-hidden", false);
  const [more, setMore] = useLocalPref<boolean>("jaguar-ink-tools-more", false);
  // Touchpad mode: click to start a line, click again to finish (no holding).
  const [clickMode, setClickMode] = useLocalPref<boolean>("jaguar-ink-click-mode", false);
  const [lineOpen, setLineOpen] = useState(false);
  const [dragPlace, setDragPlace] = useState<{ x: number; y: number } | null>(null);
  const [sx, sy] = savedPlace.split(",").map(Number);
  const place = dragPlace ?? (savedPlace ? { x: sx, y: sy } : { x: 0.5, y: 0 });
  const lastPlace = useRef<{ x: number; y: number } | null>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const pillRef = useRef<HTMLDivElement>(null);
  const moving = useRef<{
    x: number;
    y: number;
    left: number;
    top: number;
    roomX: number;
    roomY: number;
  } | null>(null);

  const svgRef = useRef<SVGSVGElement>(null);
  const liveRef = useRef<SVGPathElement>(null);
  const drawing = useRef<{ id: number; stroke: InkStroke } | null>(null);
  const penDown = useRef(false);
  const frame = useRef(0);
  const erased = useRef<InkStroke[] | null>(null);
  // Where and when the last line ended, so lifting and carrying on joins it.
  const pointerKind = useRef("mouse");
  // The last height we asked for, so a burst of moves asks only once.
  const askedHeight = useRef(0);
  // The lines without the one being continued (until the note re-renders).
  const base = useRef<InkStroke[] | null>(null);
  const lastEnd = useRef<{ x: number; y: number; at: number; pointerType: string } | null>(null);

  const save = (next: InkStroke[]) => {
    lastEnd.current = null; // undo, erase or clear: nothing to carry on from
    updateAttributes({ strokes: JSON.stringify(next) });
  };

  /** Screen position -> drawing units. */
  function toInk(e: { clientX: number; clientY: number }) {
    return toInkPoint(e.clientX, e.clientY, svgRef.current!.getBoundingClientRect());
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
    if (tool !== "eraser") {
      const step = inkStep({
        type: "down",
        drawing: !!drawing.current,
        clickMode,
        pointerType: e.pointerType,
        buttons: e.buttons,
      });
      if (step === "finish") {
        addPoints(drawing.current!, [e.nativeEvent]);
        return finish();
      }
      if (clickMode && e.pointerType === "mouse") return begin(e); // no capture: moves come without a press
    }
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
    begin(e);
  }

  /** Start a line where the pointer is. */
  function begin(e: React.PointerEvent<SVGSVGElement>) {
    if (tool === "eraser") return;
    const [x, y] = toInk(e);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    const pressure = e.pointerType === "pen";
    pointerKind.current = e.pointerType;
    // Lifted your finger and carried on from the same spot: same line.
    const prev = strokes[strokes.length - 1];
    if (
      prev &&
      prev.tool === tool &&
      prev.color === (tool === "highlighter" ? HIGHLIGHT : color) &&
      shouldJoin(lastEnd.current, { x, y, at: performance.now(), pointerType: e.pointerType })
    ) {
      drawing.current = { id: e.pointerId, stroke: { ...prev, points: [...prev.points] } };
      lastEnd.current = null;
      base.current = strokes.slice(0, -1);
      save(base.current); // it's drawn live until you lift again
      if (clickMode && e.pointerType === "mouse") setLineOpen(true);
      paintLive();
      return;
    }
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
    if (clickMode && e.pointerType === "mouse") setLineOpen(true);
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
    if (!editable || tool === "eraser") return;
    const step = inkStep({
      type: "move",
      drawing: !!drawing.current,
      clickMode,
      pointerType: e.pointerType,
      buttons: e.buttons,
    });
    // "begin": still pressing but the browser dropped the line (it sometimes
    // "cancels" a drag halfway): carry on instead of leaving a gap.
    if (step === "begin") begin(e);
    // "finish": the button was already released (we missed the "up").
    if (step === "finish") return finish();
    const d = drawing.current;
    if (!d || step === "ignore") return;
    if (d.id !== e.pointerId) d.id = e.pointerId;
    addPoints(d, list);
  }

  function addPoints(d: { stroke: InkStroke }, list: PointerEvent[]) {
    for (const ev of list) {
      const [x, y] = toInk(ev);
      if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
      d.stroke.points.push(roundPoint(x, y, d.stroke.pressure ? ev.pressure || 0.5 : 0.5));
      // Near the bottom? Add paper underneath while you keep writing.
      const grown = grownHeight(height, y);
      if (grown > height && grown > askedHeight.current) {
        askedHeight.current = grown;
        updateAttributes({ height: grown });
      }
    }
    if (!frame.current) frame.current = requestAnimationFrame(paintLive);
  }

  function onUp(e: React.PointerEvent<SVGSVGElement>) {
    if (e.pointerType === "pen") penDown.current = false;
    erased.current = null;
    const step = inkStep({
      type: "up",
      drawing: drawing.current?.id === e.pointerId,
      clickMode,
      pointerType: e.pointerType,
      buttons: e.buttons,
    });
    if (step === "finish") finish();
  }

  /** Lift the pen: save the line to the note. */
  function finish() {
    const d = drawing.current;
    if (!d) return;
    drawing.current = null;
    setLineOpen(false);
    cancelAnimationFrame(frame.current);
    frame.current = 0;
    liveRef.current?.setAttribute("d", "");
    // A single tap still leaves a dot.
    if (d.stroke.points.length === 1) d.stroke.points.push([...d.stroke.points[0]]);
    save([...(base.current ?? strokes), d.stroke]);
    base.current = null;
    const end = d.stroke.points[d.stroke.points.length - 1];
    lastEnd.current = {
      x: end[0],
      y: end[1],
      at: performance.now(),
      pointerType: pointerKind.current,
    };
  }

  // ---- Moving the toolbar: its spot is kept as 0-1 across and down the page ----
  function startMove(e: React.PointerEvent<HTMLSpanElement>) {
    e.preventDefault();
    e.stopPropagation();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* fine without capture */
    }
    const track = trackRef.current!.getBoundingClientRect();
    const pill = pillRef.current!.getBoundingClientRect();
    moving.current = {
      x: e.clientX,
      y: e.clientY,
      left: pill.left - track.left,
      top: pill.top - track.top,
      roomX: Math.max(1, track.width - pill.width),
      roomY: Math.max(1, track.height - pill.height),
    };
  }
  function moveTools(e: React.PointerEvent<HTMLSpanElement>) {
    const m = moving.current;
    if (!m) return;
    const clamp = (v: number) => Math.min(1, Math.max(0, v));
    const next = {
      x: clamp((m.left + e.clientX - m.x) / m.roomX),
      y: clamp((m.top + e.clientY - m.y) / m.roomY),
    };
    lastPlace.current = next;
    setDragPlace(next);
  }
  function endMove() {
    if (!moving.current) return;
    moving.current = null;
    const p = lastPlace.current;
    if (p) setSavedPlace(`${p.x.toFixed(3)},${p.y.toFixed(3)}`);
    lastPlace.current = null;
    setDragPlace(null);
  }

  const line = "color-mix(in oklab, var(--color-foreground) 7%, transparent)";
  const paperStyle: React.CSSProperties =
    paper === "lines"
      ? {
          backgroundImage: `repeating-linear-gradient(to bottom, transparent 0, transparent 35px, ${line} 35px, ${line} 36px)`,
        }
      : paper === "grid"
        ? {
            backgroundImage: `linear-gradient(to right, ${line} 1px, transparent 1px), linear-gradient(to bottom, ${line} 1px, transparent 1px)`,
            backgroundSize: "28px 28px",
          }
        : {};

  return (
    <NodeViewWrapper className="ink-block my-4" data-drag-handle={false}>
      <div
        className="bg-surface ring-border/70 relative overflow-hidden rounded-2xl ring-1"
        onPointerLeave={(e) => {
          // Touchpad mode: moving off the drawing finishes the line.
          if (clickMode && e.pointerType === "mouse" && drawing.current) finish();
        }}
      >
        {editable && !toolsHidden && (
          // The area the toolbar can move in (12px in from the edges).
          <div
            ref={trackRef}
            contentEditable={false}
            className="pointer-events-none absolute inset-3 z-10"
          >
            {/* One floating pill, like modern drawing apps. Drag it by its handle. */}
            <div
              ref={pillRef}
              className="bg-surface/95 ring-border/80 pointer-events-auto absolute flex max-w-full flex-nowrap items-center gap-0.5 rounded-full py-1 pr-1.5 pl-0.5 shadow-[0_4px_16px_-4px_rgb(0_0_0/0.18)] ring-1 backdrop-blur"
              style={{
                left: `${place.x * 100}%`,
                top: `${place.y * 100}%`,
                transform: `translate(-${place.x * 100}%, -${place.y * 100}%)`,
              }}
            >
              <span
                role="button"
                tabIndex={-1}
                title="Drag to move the tools"
                aria-label="Move the tools"
                onPointerDown={startMove}
                onPointerMove={moveTools}
                onPointerUp={endMove}
                onPointerCancel={endMove}
                className="text-muted/70 hover:text-foreground grid h-8 w-5 cursor-grab touch-none place-items-center active:cursor-grabbing"
              >
                <GripVertical className="size-4" />
              </span>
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
              {/* Current colour: tap to open the rest of the tools */}
              <button
                type="button"
                title="Colour, size and paper"
                aria-label="Colour, size and paper"
                onClick={() => setMore(!more)}
                className="grid size-8 place-items-center rounded-full"
              >
                <span
                  className="size-[18px] rounded-full"
                  style={{ background: tool === "highlighter" ? HIGHLIGHT : color }}
                />
              </button>
              <ToolBtn
                label="Undo last line"
                disabled={!strokes.length}
                onClick={() => save(strokes.slice(0, -1))}
              >
                <Undo2 />
              </ToolBtn>
              <ToolBtn label={more ? "Fewer tools" : "More tools"} onClick={() => setMore(!more)}>
                <ChevronRight
                  className={cn("transition-transform duration-300", more && "rotate-180")}
                />
              </ToolBtn>
              {/* The rest slides out to the right when you open it */}
              <div
                aria-hidden={!more}
                className={cn(
                  "flex items-center gap-0.5 overflow-hidden transition-[max-width,opacity] duration-300 ease-out",
                  more ? "max-w-[620px] opacity-100" : "pointer-events-none max-w-0 opacity-0",
                )}
              >
                <Divider />
                {COLORS.map((c) => {
                  const on = color === c.value && tool === "pen";
                  return (
                    <button
                      key={c.value}
                      type="button"
                      title={c.name}
                      aria-label={`${c.name} ink`}
                      aria-pressed={on}
                      onClick={() => {
                        setColor(c.value);
                        setTool("pen");
                      }}
                      className="grid size-8 place-items-center rounded-full"
                    >
                      <span
                        className={cn(
                          "size-[18px] rounded-full transition-transform",
                          on ? "ring-surface scale-110 ring-2 ring-offset-0" : "hover:scale-110",
                        )}
                        style={{
                          background: c.value,
                          boxShadow: on
                            ? `0 0 0 4px color-mix(in oklab, ${c.value} 30%, transparent)`
                            : undefined,
                        }}
                      />
                    </button>
                  );
                })}
                <Divider />
                {SIZES.map((s) => (
                  <button
                    key={s.value}
                    type="button"
                    title={s.name}
                    aria-label={`${s.name} pen`}
                    aria-pressed={size === s.value}
                    onClick={() => setSize(s.value)}
                    className={cn(
                      "grid size-8 place-items-center rounded-full transition-colors",
                      size === s.value ? "bg-foreground/[0.08]" : "hover:bg-foreground/[0.05]",
                    )}
                  >
                    <span
                      className="bg-foreground/80 rounded-full"
                      style={{ width: s.value + 1, height: s.value + 1 }}
                    />
                  </button>
                ))}
                <Divider />
                {PAPERS.map((p) => (
                  <ToolBtn
                    key={p.value}
                    label={`${p.name} paper`}
                    on={paper === p.value}
                    onClick={() => updateAttributes({ paper: p.value })}
                  >
                    <p.icon />
                  </ToolBtn>
                ))}

                <Divider />
                <ToolBtn
                  label={
                    clickMode
                      ? "Touchpad mode is on: click to start a line, click again to finish"
                      : "Touchpad mode: click to start a line, click again to finish (no holding)"
                  }
                  on={clickMode}
                  onClick={() => {
                    finish();
                    setClickMode(!clickMode);
                  }}
                >
                  <MousePointerClick />
                </ToolBtn>
                <ToolBtn
                  label="Clear the drawing"
                  disabled={!strokes.length}
                  onClick={() => window.confirm("Clear this whole drawing?") && save([])}
                >
                  <Trash2 />
                </ToolBtn>
                <ToolBtn
                  label="Hide the tools (bring them back with the pen button)"
                  onClick={() => setToolsHidden(true)}
                >
                  <EyeOff />
                </ToolBtn>
              </div>
            </div>
          </div>
        )}
        {editable && toolsHidden && (
          <button
            type="button"
            contentEditable={false}
            onClick={() => setToolsHidden(false)}
            title="Show the drawing tools"
            aria-label="Show the drawing tools"
            className="bg-foreground text-background absolute top-3 right-3 z-10 grid size-9 place-items-center rounded-full shadow-lg transition-transform hover:scale-105"
          >
            <PenLine className="size-4" />
          </button>
        )}
        <svg
          ref={svgRef}
          viewBox={`0 0 ${INK_WIDTH} ${height}`}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          // A "cancel" is the browser interrupting, not you lifting the pen: keep the line going.
          onPointerCancel={() => {}}

          onDragStart={(e) => e.preventDefault()}
          className={cn(
            "block w-full touch-none select-none",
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
        {editable && clickMode && (
          <p
            contentEditable={false}
            className={cn(
              "border-border/60 flex items-center justify-center gap-1.5 border-t px-3 py-1.5 text-center text-[12px]",
              lineOpen ? "bg-brand/10 text-foreground" : "text-muted",
            )}
          >
            <MousePointerClick className="size-3.5 shrink-0" />
            {lineOpen
              ? "Drawing… move to draw (you can lift your finger and slide again). Click to finish."
              : "Touchpad mode: click once to start a line, move to draw, click again to finish."}
          </p>
        )}
        {editable && (
          <button
            type="button"
            contentEditable={false}
            onClick={() => updateAttributes({ height: height + 300 })}
            className="text-muted hover:text-foreground hover:bg-foreground/[0.03] flex h-8 w-full items-center justify-center gap-1 text-[12px] transition-colors"
          >
            <Plus className="size-3.5" /> More paper
            <span className="text-muted/70">
              · it also grows by itself as you write near the bottom
            </span>
          </button>
        )}
      </div>
    </NodeViewWrapper>
  );
}

function Divider() {
  return <span className="bg-border mx-1 h-5 w-px" aria-hidden />;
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
        "grid size-8 place-items-center rounded-full transition-colors disabled:opacity-30 [&_svg]:size-[17px]",
        on
          ? "bg-foreground text-background"
          : "text-muted hover:text-foreground hover:bg-foreground/[0.06]",
      )}
    >
      {children}
    </button>
  );
}
