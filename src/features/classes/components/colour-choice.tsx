"use client";
/** The colour of the open class: a button in that colour, and the others to pick from. */
import { useRef } from "react";
import { cn } from "@/lib/utils";
import { CLASS_COLOURS, COLOUR_NAMES, type ClassColour } from "../class-colours";

export function ColourChoice({
  colour,
  onPick,
}: {
  colour: ClassColour;
  onPick: (colour: ClassColour) => void;
}) {
  const box = useRef<HTMLDetailsElement>(null);
  const close = () => {
    if (box.current) box.current.open = false;
  };
  return (
    <details
      ref={box}
      className="relative"
      onKeyDown={(e) => e.key === "Escape" && close()}
      // Clicking or tabbing anywhere else closes it.
      onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && close()}
    >
      <summary
        aria-label={`Class colour: ${COLOUR_NAMES[colour]}`}
        title="Class colour"
        className="bg-surface-raised hover:bg-foreground/10 grid size-10 cursor-pointer list-none place-items-center rounded-full transition-colors [&::-webkit-details-marker]:hidden"
      >
        <span aria-hidden className={cn(colour, "bg-brand size-4 rounded-full")} />
      </summary>
      <div
        role="group"
        aria-label="Pick a colour for this class"
        className="border-border bg-surface dark:bg-surface-raised absolute top-12 right-0 z-20 w-max rounded-2xl border p-4"
      >
        <p className="text-[13px] font-semibold">Colour for this class</p>
        <div className="mt-3 flex gap-2">
          {CLASS_COLOURS.map((c) => (
            <button
              key={c}
              type="button"
              aria-label={COLOUR_NAMES[c]}
              title={COLOUR_NAMES[c]}
              aria-pressed={c === colour}
              onClick={() => {
                onPick(c);
                close();
              }}
              className={cn(
                c,
                "bg-brand outline-foreground size-8 rounded-full outline-offset-2 focus-visible:outline-2",
                c === colour && "outline-2",
              )}
            />
          ))}
        </div>
      </div>
    </details>
  );
}
