"use client";
/** The pin a mentor likes: its shape, then its colour. The chart shows it at once. */
import { PIN_COLOURS, PIN_SHAPES, type PinLook } from "@/features/charting/pin-look";
import { PinDrawing } from "@/features/trade/components/pin-shape";
import { cn } from "@/lib/utils";

export function LookPicker({ look, onPick }: { look: PinLook; onPick: (look: PinLook) => void }) {
  return (
    <div className="mt-2.5 space-y-2.5">
      <div role="group" aria-label="Pin shape" className="flex gap-1.5">
        {PIN_SHAPES.map(({ id, name }) => (
          <button
            key={id}
            type="button"
            title={name}
            aria-label={name}
            aria-pressed={look.shape === id}
            onClick={() => onPick({ ...look, shape: id })}
            className={cn(
              "border-border bg-surface grid h-13 w-14 place-items-center rounded-lg border",
              look.shape === id && "border-foreground",
            )}
          >
            <PinDrawing look={{ ...look, shape: id }} className="h-10 w-auto" />
          </button>
        ))}
      </div>
      <div role="group" aria-label="Pin colour" className="flex gap-2.5">
        {PIN_COLOURS.map(({ id, name, fill }) => (
          <button
            key={id}
            type="button"
            title={name}
            aria-label={name}
            aria-pressed={look.colour === id}
            onClick={() => onPick({ ...look, colour: id })}
            style={{ backgroundColor: fill }}
            className={cn(
              "outline-foreground size-6 rounded-full outline-offset-2",
              look.colour === id && "outline-2",
            )}
          />
        ))}
      </div>
    </div>
  );
}
