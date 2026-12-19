"use client";
/**
 * A whole screen for one chart with a panel beside it: the corrected chart while a mentor makes it
 * and while a student compares it. The same frame as a trade's own page (trade-view/trade-page.tsx).
 */
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useEffect, type ReactNode } from "react";

export function ChartScreen({
  backHref,
  backLabel,
  title,
  note,
  actions,
  chart,
  panel,
}: {
  backHref: string;
  backLabel: string;
  title: string;
  note: string;
  /** In the middle of the top bar. */
  actions?: ReactNode;
  chart: ReactNode;
  panel: ReactNode;
}) {
  // The page underneath must not scroll behind this one.
  useEffect(() => {
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = before;
    };
  }, []);
  return (
    <div className="bg-background fixed inset-0 z-50 flex flex-col">
      <header className="border-border flex h-13 shrink-0 items-center gap-2.5 border-b px-2">
        <Link
          href={backHref}
          aria-label={backLabel}
          title={backLabel}
          className="text-muted hover:text-foreground hover:bg-foreground/5 grid size-8 shrink-0 place-items-center rounded-md"
        >
          <ArrowLeft className="size-4" />
        </Link>
        <div className="min-w-0 flex-1">
          <h1 dir="auto" className="truncate text-[13.5px] leading-tight font-semibold">
            {title}
          </h1>
          <p className="text-muted truncate text-[12px]">{note}</p>
        </div>
        {actions}
        <div className="flex-1" />
      </header>
      <div className="flex min-h-0 flex-1">
        <section aria-label="Chart" className="min-w-0 flex-1">
          {chart}
        </section>
        <aside
          aria-label="Details"
          className="border-border w-[320px] shrink-0 space-y-3 overflow-y-auto border-l p-3 text-[13px]"
        >
          {panel}
        </aside>
      </div>
    </div>
  );
}

/** One part of the panel beside the chart. */
export const PanelCard = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="bg-surface-raised rounded-xl p-4">
    <h2 className="mb-3 text-[13px] font-semibold">{title}</h2>
    {children}
  </section>
);

/** Two or three answers, one of them on. */
export function Segments<T extends string>({
  label,
  options,
  value,
  onPick,
}: {
  label: string;
  options: readonly { id: T; name: string }[];
  value: T;
  onPick: (id: T) => void;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="bg-surface-raised flex shrink-0 rounded-full p-1"
    >
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          aria-pressed={o.id === value}
          onClick={() => onPick(o.id)}
          className={`h-8 rounded-full px-4 text-[13px] font-medium transition-colors ${
            o.id === value ? "bg-foreground text-background" : "text-muted hover:text-foreground"
          }`}
        >
          {o.name}
        </button>
      ))}
    </div>
  );
}
