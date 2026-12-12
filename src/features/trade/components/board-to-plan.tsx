"use client";
/**
 * On the whiteboard: "Save to plan", one click from the drawing you just made
 * to the picture of a step in your strategy ("Find it" steps, plan-steps.ts).
 * Draw the model once on a blank board, and the Strategy page and the Trade
 * screen's plan panel show it beside that step from then on.
 *
 * The picture is the chart with your drawings (chart-picture.ts), made small
 * (shrink-image.ts) and checked like every plan picture (isSafePicture).
 */
import { ImagePlus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { PLAN_SECTION } from "@/config/site";
import { useDropdown } from "@/components/ui/use-dropdown";
import { shrinkCanvas } from "@/features/plan/components/shrink-image";
import { setStepPicture } from "@/features/plan/plan-steps";
import { setPlanSteps, useActivePlan } from "@/features/plan/plan-store";
import { cn } from "@/lib/utils";

/** How long the "Saved" note stays. */
const NOTE_MS = 3500;

export function BoardToPlanMenu({
  takePicture,
}: {
  takePicture: () => Promise<HTMLCanvasElement | null | undefined>;
}) {
  const plan = useActivePlan();
  const { open, setOpen, ref } = useDropdown();
  const [note, setNote] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const say = (text: string) => {
    setNote(text);
    window.setTimeout(() => setNote(null), NOTE_MS);
  };

  async function saveTo(step: number) {
    if (!plan) return;
    setOpen(false);
    setSaving(true);
    try {
      const shot = await takePicture();
      if (!shot) return say("Couldn't take a picture of the chart. Try again.");
      const next = setStepPicture(
        { steps: plan.steps, stepPictures: plan.stepPictures ?? [] },
        step,
        shrinkCanvas(shot),
      );
      say(
        setPlanSteps(plan.id, next)
          ? `Saved as the picture for step ${step + 1}.`
          : "This browser has no room left for pictures. Remove an old one on the Strategy page.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        disabled={saving}
        aria-expanded={open}
        title="Save this board as the picture of a step in your strategy"
        className={cn(
          "flex h-7 items-center gap-1.5 rounded-md px-2 text-[12px] font-medium transition-colors",
          "text-muted hover:text-foreground hover:bg-foreground/5 disabled:opacity-50",
        )}
      >
        <ImagePlus className="size-4" />
        Save to plan
      </button>
      {open && (
        <div
          role="menu"
          className="border-border bg-surface absolute top-full right-0 z-50 mt-1.5 w-72 rounded-lg border p-1.5 shadow-xl"
        >
          {!plan ? (
            <p className="px-2 py-2 text-[12.5px] leading-relaxed">
              You don&apos;t have a strategy yet.{" "}
              <Link href="/plan" className="text-brand-ink font-medium underline">
                Make one in {PLAN_SECTION}
              </Link>
              , then save your drawings to its steps.
            </p>
          ) : plan.steps.length === 0 ? (
            <p className="px-2 py-2 text-[12.5px] leading-relaxed">
              {plan.name || "Your strategy"} has no steps yet.{" "}
              <Link href="/plan" className="text-brand-ink font-medium underline">
                Add your steps
              </Link>{" "}
              (how you find a trade), then save a picture to each.
            </p>
          ) : (
            <>
              <p className="text-muted px-2 pt-1 pb-1.5 text-[11.5px] leading-snug">
                Save this board as the picture for a step of{" "}
                <span className="text-foreground font-medium">{plan.name || "your strategy"}</span>
              </p>
              {plan.steps.map((text, i) => (
                <button
                  key={i}
                  type="button"
                  role="menuitem"
                  onClick={() => void saveTo(i)}
                  className="hover:bg-foreground/5 flex w-full items-start gap-2 rounded-md px-2 py-1.5 text-left text-[12.5px]"
                >
                  <span className="text-muted tabular w-4 shrink-0">{i + 1}.</span>
                  <span className="min-w-0 flex-1">{text || "(a step with no words yet)"}</span>
                  {plan.stepPictures?.[i] && (
                    <span className="text-muted shrink-0 text-[11px]">replaces picture</span>
                  )}
                </button>
              ))}
            </>
          )}
        </div>
      )}
      {note && (
        <p
          role="status"
          className="border-border bg-surface absolute top-full right-0 z-50 mt-1.5 w-64 rounded-lg border px-3 py-2 text-[12px] shadow-lg"
        >
          {note}
        </p>
      )}
    </div>
  );
}
