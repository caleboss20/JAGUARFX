/** One labelled box in the class forms: label, box, then a hint or what's wrong. */
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export const FIELD_BOX =
  "border-border bg-surface text-foreground focus:border-brand h-11 w-full rounded-lg border px-3.5 text-[14px] transition-colors outline-none";

export function Field({
  label,
  hint,
  problem,
  className,
  id,
  ...props
}: ComponentProps<"input"> & { id: string; label: string; hint?: string; problem?: string }) {
  return (
    <div className={className}>
      <label htmlFor={id} className="text-[13px] font-semibold">
        {label}
      </label>
      <input
        id={id}
        aria-invalid={!!problem}
        aria-describedby={`${id}-note`}
        className={cn(FIELD_BOX, "tabular mt-1.5", problem && "border-brand")}
        {...props}
      />
      <p
        id={`${id}-note`}
        className={cn("mt-1.5 text-[12px]", problem ? "text-brand-ink font-medium" : "text-muted")}
      >
        {problem ?? hint}
      </p>
    </div>
  );
}
