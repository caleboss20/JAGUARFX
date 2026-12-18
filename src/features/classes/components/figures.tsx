/** A row of numbers, each finished by a plain sentence that says what it counts. */
import { cn } from "@/lib/utils";

/** Flat: the founder wants no shadows on the dashboard. */
export const FLAT_CARD = "bg-surface-raised rounded-2xl";
/** The student's page is the other way round: white, rounder cards on a sheet with a soft wash of colour. */
export const SOFT_SHEET =
  "from-sheet-warm via-surface-raised dark:via-surface to-sheet-cool rounded-[32px] bg-linear-to-br";
export const SOFT_CARD = "bg-surface dark:bg-surface-raised rounded-3xl";

export type Figure = { value: string; text: string; className?: string };

export function Figures({ figures }: { figures: Figure[] }) {
  return (
    <ul className="grid grid-cols-2 gap-5 @3xl:grid-cols-4">
      {figures.map((f) => (
        <li key={f.text} className={cn(FLAT_CARD, "p-5")}>
          <p
            className={cn(
              "font-display tabular text-[28px] leading-none font-semibold tracking-tight",
              f.className,
            )}
          >
            {f.value}
          </p>
          <p className="text-muted mt-2.5 text-[13px] leading-snug">{f.text}</p>
        </li>
      ))}
    </ul>
  );
}
