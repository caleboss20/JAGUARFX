"use client";
/**
 * "Find it": the plan's steps, each with an optional chart picture of what
 * that step looks like (step 3 "break of structure" shows a break of
 * structure). Type a step; Enter adds the next one, Backspace on an empty
 * one removes it. The picture button adds a picture (shrunk to a small
 * JPEG); click a picture to see it big. Changes go through plan-steps.ts so
 * every picture stays with its step.
 */
import { ImagePlus, X } from "lucide-react";
import { useRef, useState } from "react";
import { PictureViewer } from "@/components/ui/picture-viewer";
import { setPlanSteps, type Plan } from "../plan-store";
import {
  cleanStepPictures,
  insertStep,
  removeStep,
  renameStep,
  setStepPicture,
  type Steps,
} from "../plan-steps";
import { shrinkImage } from "./shrink-image";

export function StepsEditor({ plan, addLabel }: { plan: Plan; addLabel: string }) {
  const current: Steps = {
    steps: plan.steps,
    stepPictures: cleanStepPictures(plan.stepPictures, plan.steps.length),
  };
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const fileInput = useRef<HTMLInputElement>(null);
  const [pictureFor, setPictureFor] = useState<number | null>(null);
  const [big, setBig] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const save = (next: Steps) => {
    if (!setPlanSteps(plan.id, next))
      setError(
        "This browser has no room left for that picture. Remove an old one, or use a smaller one.",
      );
    else setError(null);
  };
  const add = (at = current.steps.length) => {
    save(insertStep(current, at));
    requestAnimationFrame(() => refs.current[at]?.focus());
  };
  const withPictures = current.stepPictures.map((src, i) => ({ src, i })).filter((x) => x.src);

  async function pick(files: FileList | null) {
    const file = files?.[0];
    const at = pictureFor;
    if (!file || at === null || !file.type.startsWith("image/")) return;
    try {
      save(setStepPicture(current, at, await shrinkImage(file)));
    } catch {
      setError("Couldn't add that picture. Try a PNG or JPG.");
    }
  }

  return (
    <>
      <ul className="mt-2 space-y-1">
        {current.steps.map((step, i) => {
          const src = current.stepPictures[i];
          return (
            <li key={i} className="group flex items-center gap-2.5">
              <span className="bg-foreground/[0.06] text-muted grid size-5 shrink-0 place-items-center rounded-full text-[10.5px] font-semibold">
                {i + 1}
              </span>
              <input
                ref={(el) => {
                  refs.current[i] = el;
                }}
                value={step}
                onChange={(e) => save(renameStep(current, i, e.target.value))}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    add(i + 1);
                  } else if (e.key === "Backspace" && step === "") {
                    e.preventDefault();
                    save(removeStep(current, i));
                    requestAnimationFrame(() => refs.current[Math.max(0, i - 1)]?.focus());
                  }
                }}
                placeholder="Type here…"
                className="hover:bg-foreground/[0.03] focus:bg-foreground/[0.04] min-w-0 flex-1 rounded-md bg-transparent px-1.5 py-1 text-[13px] outline-none"
              />
              {src ? (
                <span className="relative shrink-0">
                  <button
                    type="button"
                    onClick={() => setBig(withPictures.findIndex((x) => x.i === i))}
                    aria-label={`See the picture for step ${i + 1}`}
                    className="border-border block h-9 w-12 cursor-zoom-in overflow-hidden rounded border"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element -- local data URL */}
                    <img src={src} alt={`Step ${i + 1}`} className="size-full object-cover" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Remove the picture for step ${i + 1}`}
                    onClick={() => save(setStepPicture(current, i, ""))}
                    className="bg-surface border-border text-muted hover:text-foreground absolute -top-1.5 -right-1.5 hidden size-4 place-items-center rounded-full border group-hover:grid"
                  >
                    <X className="size-2.5" />
                  </button>
                </span>
              ) : (
                <button
                  type="button"
                  aria-label={`Add a picture for step ${i + 1}`}
                  title="Add a chart picture of this step"
                  onClick={() => {
                    setPictureFor(i);
                    fileInput.current?.click();
                  }}
                  className="text-muted hover:text-foreground opacity-0 group-focus-within:opacity-100 group-hover:opacity-100"
                >
                  <ImagePlus className="size-3.5" />
                </button>
              )}
              <button
                type="button"
                aria-label="Remove"
                onClick={() => save(removeStep(current, i))}
                className="text-muted hover:text-foreground opacity-0 group-focus-within:opacity-100 group-hover:opacity-100"
              >
                <X className="size-3.5" />
              </button>
            </li>
          );
        })}
        <li>
          <button
            type="button"
            onClick={() => add()}
            className="text-muted hover:text-foreground flex items-center gap-1.5 rounded-md px-1 py-1 text-[12px] font-medium"
          >
            + {addLabel}
          </button>
        </li>
      </ul>
      {error && <p className="text-muted mt-1 text-[12px]">{error}</p>}
      <input
        ref={fileInput}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={(e) => {
          void pick(e.target.files);
          e.target.value = "";
        }}
      />
      {big !== null && withPictures.length > 0 && (
        <PictureViewer
          pictures={withPictures.map((x) => x.src)}
          index={Math.max(0, big)}
          onIndex={setBig}
          onClose={() => setBig(null)}
        />
      )}
    </>
  );
}
