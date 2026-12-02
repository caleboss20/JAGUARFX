"use client";
/**
 * A small (i) button that opens a card explaining a term in plain words.
 * Built for beginners: click (not hover) so it works on any device and stays
 * open while they read. Closes on a click outside or Esc.
 *
 *   <InfoTip title="Free margin">Equity minus margin: …</InfoTip>
 */
import { Info, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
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
  const id = useId();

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

  return (
    <span ref={ref} className={cn("relative inline-flex", className)}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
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
      {open && (
        <span
          id={id}
          role="dialog"
          aria-label={title}
          className={cn(
            "border-border bg-surface text-foreground animate-fade-up absolute top-full z-50 mt-2 block w-72 rounded-lg border p-3 text-left shadow-xl",
            align === "right" ? "right-0" : "left-0",
          )}
        >
          <span className="flex items-start justify-between gap-2">
            <span className="text-[12.5px] font-semibold">{title}</span>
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
        </span>
      )}
    </span>
  );
}
