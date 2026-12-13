"use client";
/**
 * Right-click on the chart: everything you can do at that price, in one place.
 * Grouped, with icons and plain words: set your entry / stop / target or an
 * alert exactly where you clicked, copy the price, tidy the chart.
 */
import {
  BellPlus,
  BellOff,
  BookmarkPlus,
  ClipboardPaste,
  PenLine,
  ImagePlus,
  Eye,
  EyeOff,
  Camera,
  Check,
  Copy,
  Keyboard,
  Crosshair,
  ListTree,
  Maximize2,
  RotateCcw,
  ShieldX,
  Target,
  Trash2,
} from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { fitMenu } from "../menu-fit";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";
import { setHuntOn, useHunt } from "@/features/hunt/hunt-store";

export type ChartMenuAction =
  | "alert"
  | "entry"
  | "sl"
  | "tp"
  | "copy"
  | "reset"
  | "tree"
  | "picture"
  | "candles-csv"
  | "strategy-bad"
  | "avoid-long"
  | "avoid-short"
  | "fullscreen"
  | "remove-alerts"
  | "remove-drawings"
  | "remember"
  | "missed-long"
  | "missed-short"
  | "to-strategy"
  | "copy-drawing"
  | "draw-again"
  | "paste-drawing"
  | "shortcuts";

export function ChartContextMenu({
  x,
  y,
  price,
  name,
  above,
  canPlace,
  canRemember,
  alertCount,
  drawingCount,
  drawingName,
  canPaste,
  fullscreen,
  onAction,
  onClose,
}: {
  x: number;
  y: number;
  /** Price where you right-clicked, formatted. */
  price: string;
  name: string;
  /** Clicked above the current price (decides "buy/sell limit" wording). */
  above: boolean | null;
  /** Live trading chart (not a backtest): entry / stop / target / alert shown. */
  canPlace: boolean;
  /** A candle is under the pointer: Hunt can remember it. */
  canRemember: boolean;
  alertCount: number;
  drawingCount: number;
  /** The drawing you right-clicked (it's selected), e.g. "Trend line". */
  drawingName?: string;
  /** A copied drawing is waiting to be pasted. */
  canPaste: boolean;
  fullscreen: boolean;
  onAction: (a: ChartMenuAction) => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number; maxHeight?: number }>({
    left: x,
    top: y,
  });
  const [copied, setCopied] = useState(false);
  const { on: huntOn } = useHunt();

  // Keep the whole menu on screen: open upward / leftward near the edges, and
  // a menu taller than the window scrolls inside (menu-fit.ts).
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    setPos(
      fitMenu({
        x,
        y,
        width: el.offsetWidth,
        height: el.scrollHeight,
        viewWidth: window.innerWidth,
        viewHeight: window.innerHeight,
      }),
    );
  }, [x, y]);

  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) onClose();
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("pointerdown", onDown, true);
    window.addEventListener("keydown", onKey);
    window.addEventListener("resize", onClose);
    // Scrolling the chart closes the menu; scrolling the menu itself doesn't.
    const onWheel = (e: WheelEvent) => {
      if (!ref.current?.contains(e.target as Node)) onClose();
    };
    window.addEventListener("wheel", onWheel, { passive: true });
    return () => {
      window.removeEventListener("pointerdown", onDown, true);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", onClose);
      window.removeEventListener("wheel", onWheel);
    };
  }, [onClose]);

  useEffect(() => {
    ref.current?.querySelector<HTMLButtonElement>("button")?.focus();
  }, []);

  const run = (a: ChartMenuAction) => () => {
    onAction(a);
    if (a === "copy") {
      setCopied(true);
      window.setTimeout(onClose, 600);
    } else onClose();
  };

  // Arrow keys move between items, like a real menu.
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const items = [...(ref.current?.querySelectorAll<HTMLButtonElement>("button") ?? [])];
    const i = items.indexOf(document.activeElement as HTMLButtonElement);
    const next = e.key === "ArrowDown" ? i + 1 : i - 1;
    items[(next + items.length) % items.length]?.focus();
  };

  const entryHint =
    above === null ? undefined : above ? "Buy stop / sell limit" : "Buy limit / sell stop";

  return createPortal(
    <div
      ref={ref}
      role="menu"
      aria-label={`Chart menu at ${price}`}
      onKeyDown={onKeyDown}
      onContextMenu={(e) => e.preventDefault()}
      style={pos}
      className="border-border bg-surface fixed z-[80] w-64 overflow-y-auto overscroll-contain rounded-xl border p-1.5 text-[12.5px] shadow-xl"
    >
      <div className="flex items-baseline justify-between gap-2 px-2 pt-1 pb-2">
        <span className="text-muted truncate text-[11px] font-medium">{name}</span>
        <span className="tabular text-foreground text-[13px] font-semibold">{price}</span>
      </div>

      {canRemember && (
        <Group>
          <Item
            icon={<Eye />}
            label="Remember this setup"
            hint="Hunt tells you when it happens again"
            onClick={run("remember")}
          />
          <Item
            icon={<EyeOff />}
            label="Avoid: I lost a long (buy) here"
            hint="Hunt warns you when it shows up again"
            onClick={run("avoid-long")}
          />
          <Item
            icon={<EyeOff />}
            label="Avoid: I lost a short (sell) here"
            hint="Hunt warns you when it shows up again"
            onClick={run("avoid-short")}
          />
          <Item
            icon={<BookmarkPlus />}
            label="I missed a long (buy) here"
            hint="Price went up after this candle"
            onClick={run("missed-long")}
          />
          <Item
            icon={<BookmarkPlus />}
            label="I missed a short (sell) here"
            hint="Price went down after this candle"
            onClick={run("missed-short")}
          />
          <Item
            icon={<ImagePlus />}
            label="Add this chart to my strategy"
            hint="Saved as a picture of a good setup"
            onClick={run("to-strategy")}
          />
          <Item
            icon={<ImagePlus />}
            label="Add this chart to my strategy as a bad setup"
            hint="Saved under What a bad setup looks like"
            onClick={run("strategy-bad")}
          />
        </Group>
      )}
      {canPlace && (
        <Group>
          <Item icon={<BellPlus />} label="Add price alert here" onClick={run("alert")} />
          <Item
            icon={<Crosshair />}
            label="Set entry here"
            hint={entryHint}
            onClick={run("entry")}
          />
          <Item icon={<ShieldX />} label="Set stop loss here" onClick={run("sl")} />
          <Item icon={<Target />} label="Set take profit here" onClick={run("tp")} />
        </Group>
      )}
      <Group>
        <Item
          icon={copied ? <Check /> : <Copy />}
          label={copied ? "Copied" : "Copy price"}
          onClick={run("copy")}
        />
        <Item icon={<RotateCcw />} label="Reset chart view" keys="Alt+R" onClick={run("reset")} />
        <Item icon={<ListTree />} label="Everything on this chart" onClick={run("tree")} />
        <Item
          icon={huntOn ? <EyeOff /> : <Eye />}
          label={huntOn ? "Turn Hunt off" : "Turn Hunt on"}
          hint={
            huntOn
              ? "Stops watching the charts for your setups (its eye leaves the top bar)"
              : "Watches the charts for your setups again"
          }
          onClick={() => {
            setHuntOn(!huntOn);
            onClose();
          }}
        />
        <Item icon={<Camera />} label="Save chart as picture" onClick={run("picture")} />
        {/* New rows use words only, no icon (the founder's rule, 13 Dec 2026). */}
        <Item
          icon={null}
          label="Download candles (CSV)"
          hint="Every candle on this chart, for Excel or Sheets"
          onClick={run("candles-csv")}
        />
        <Item
          icon={<Maximize2 />}
          label={fullscreen ? "Exit full screen" : "Full screen"}
          keys="Alt+Enter"
          onClick={run("fullscreen")}
        />
        <Item
          icon={<Keyboard />}
          label="Keyboard shortcuts"
          keys="Ctrl+/"
          onClick={run("shortcuts")}
        />
      </Group>
      {(drawingName || canPaste) && (
        <Group>
          {drawingName && (
            <>
              <Item
                icon={<PenLine />}
                label={`Draw another ${drawingName.toLowerCase()}`}
                hint="Same tool, same style"
                onClick={run("draw-again")}
              />
              <Item
                icon={<Copy />}
                label="Copy this drawing"
                hint="Paste it here or on another chart (Ctrl+C)"
                onClick={run("copy-drawing")}
              />
            </>
          )}
          {canPaste && (
            <Item
              icon={<ClipboardPaste />}
              label="Paste drawing here"
              hint="Ctrl+V"
              onClick={run("paste-drawing")}
            />
          )}
        </Group>
      )}
      {(alertCount > 0 || drawingCount > 0) && (
        <Group>
          {alertCount > 0 && (
            <Item
              icon={<BellOff />}
              label={`Remove ${alertCount === 1 ? "the alert" : `${alertCount} alerts`} on this chart`}
              onClick={run("remove-alerts")}
            />
          )}
          {drawingCount > 0 && (
            <Item
              icon={<Trash2 />}
              label={`Remove ${drawingCount === 1 ? "the drawing" : `all ${drawingCount} drawings`}`}
              onClick={run("remove-drawings")}
            />
          )}
        </Group>
      )}
    </div>,
    document.body,
  );
}

function Group({ children }: { children: ReactNode }) {
  return <div className="border-border border-t py-1 first-of-type:border-t">{children}</div>;
}

function Item({
  icon,
  label,
  hint,
  keys,
  onClick,
}: {
  icon: ReactNode;
  label: string;
  hint?: string;
  /** Its keyboard shortcut, shown at the right like TradingView's menus. */
  keys?: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onClick}
      className={cn(
        "group/item flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left outline-none",
        "hover:bg-foreground/[0.05] focus-visible:bg-foreground/[0.05]",
      )}
    >
      <span className="text-muted group-hover/item:text-foreground grid size-4 shrink-0 place-items-center [&>svg]:size-4">
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate">{label}</span>
        {hint && <span className="text-muted block text-[10.5px]">{hint}</span>}
      </span>
      {keys && <kbd className="text-muted shrink-0 font-sans text-[10.5px]">{keys}</kbd>}
    </button>
  );
}
