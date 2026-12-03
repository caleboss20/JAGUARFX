"use client";
/**
 * A small (i) button that opens a card explaining a term in plain words.
 * Built for beginners: click (not hover) so it works on any device and stays
 * open while they read. Closes on a click outside or Esc.
 *
 *   <InfoTip title="Free margin">Equity minus margin: …</InfoTip>
 */
import { Info, X } from "lucide-react";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";

export function InfoTip({
  title,
  children,
  align = "left",
  className,
}: {
  title: string;
  children: React.ReactNode;
  /** Which edge of the button the card lines up with (use "right" near the screen's right edge). */
  align?: "left" | "right";
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  const card = useRef<HTMLSpanElement>(null);
  const id = useId();
  // The card floats above everything (fixed, in a portal) and is kept inside
  // the window, so panels with hidden overflow can never cut it off.
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);

  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const b = ref.current?.getBoundingClientRect();
      const c = card.current;
      if (!b || !c) return;
      const w = c.offsetWidth;
      const h = c.offsetHeight;
      const gap = 8;
      let left = align === "right" ? b.right - w : b.left;
      left = Math.min(Math.max(gap, left), window.innerWidth - w - gap);
      let top = b.bottom + gap;
      if (top + h > window.innerHeight - gap) top = Math.max(gap, b.top - h - gap); // flip above
      setPos({ top, left });
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open, align]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!ref.current?.contains(t) && !card.current?.contains(t)) setOpen(false);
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

  return (
    <span ref={ref} className={cn("relative inline-flex", className)}>
      <button
        type="button"
        onClick={() => {
          setPos(null);
          setOpen((o) => !o);
        }}
        aria-label={`What is ${title}?`}
        aria-expanded={open}
        aria-controls={id}
        className={cn(
          "text-muted hover:text-foreground grid size-4 place-items-center rounded-full transition-colors",
          open && "text-brand-ink",
        )}
      >
        <Info className="size-3" />
      </button>
      {open &&
        createPortal(
          <span
            ref={card}
            id={id}
            role="dialog"
            aria-label={title}
            style={pos ?? { top: 0, left: 0, visibility: "hidden" }}
            className="border-border bg-surface text-foreground animate-fade-up fixed z-[100] block w-72 max-w-[calc(100vw-16px)] rounded-lg border p-3 text-left shadow-xl"
          >
            <span className="flex items-start justify-between gap-2">
              <span className="text-[12px] font-semibold">{title}</span>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close"
                className="text-muted hover:text-foreground -m-1 grid size-6 place-items-center rounded"
              >
                <X className="size-3.5" />
              </button>
            </span>
            <span className="text-muted [&_b]:text-foreground mt-1.5 block space-y-1.5 text-[12px] leading-relaxed font-normal whitespace-normal">
              {children}
            </span>
          </span>,
          document.body,
        )}
    </span>
  );
}
