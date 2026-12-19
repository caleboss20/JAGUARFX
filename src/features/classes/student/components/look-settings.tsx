"use client";
/**
 * A student's own settings for one class: its colour, the picture on its banner,
 * and whether the mentor may watch a trade while it runs. Every choice counts at
 * once, so there is nothing to save.
 */
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { PICTURE_TYPES } from "@/features/auth/profile";
import { shrinkImage } from "@/features/plan/components/shrink-image";
import { prefChanged, useLocalPref } from "@/features/trade/use-local-pref";
import { cn } from "@/lib/utils";
import { waitsForClose, WAIT_KEY, withChoice } from "../live-choice";
import { COLOURS, NO_PICTURE, pictureKey, type BannerPicture } from "../class-look";

const MOST_MB = 10;

/** Puts the picture in this browser, and says so when there is no room for it. */
function savePicture(classId: string, value: string): string | null {
  const key = pictureKey(classId);
  try {
    if (value) localStorage.setItem(key, value);
    else localStorage.removeItem(key);
  } catch {
    return "There is no room to save that picture in this browser.";
  }
  prefChanged(key);
  return null;
}

/** Kept on the student's side only; the mentor isn't told what was chosen. */
export function LookSettings({
  classId,
  colour,
  onColour,
  picture,
}: {
  classId: string;
  colour: string;
  onColour: (colour: string) => void;
  picture: BannerPicture;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [waiting, setWaiting] = useLocalPref<string>(WAIT_KEY, "");
  const waits = waitsForClose(waiting, classId);
  const isOwnColour = !Object.hasOwn(COLOURS, colour);

  const upload = async (chosen: File | undefined) => {
    if (!chosen) return;
    if (!PICTURE_TYPES.includes(chosen.type)) return setProblem("Pick a JPG, PNG, WebP or GIF.");
    if (chosen.size > MOST_MB * 1024 * 1024)
      return setProblem(`That picture is over ${MOST_MB} MB. Pick a smaller one.`);
    try {
      setProblem(savePicture(classId, await shrinkImage(chosen)));
    } catch {
      setProblem("That picture couldn't be opened. Try another one.");
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => dialog.current?.showModal()}
        className="bg-surface-raised hover:bg-foreground/10 flex h-10 items-center gap-2 rounded-full px-4 text-[13.5px] font-medium transition-colors"
      >
        <span aria-hidden className="bg-brand size-3 rounded-full" />
        Customize
      </button>
      <dialog
        ref={dialog}
        aria-label="Customize this class"
        // A click on the dark backdrop counts as a click on the dialog itself.
        onClick={(e) => e.target === e.currentTarget && dialog.current?.close()}
        className="bg-surface text-foreground m-auto w-[min(480px,calc(100vw-2rem))] rounded-3xl p-0 backdrop:bg-black/40"
      >
        <div className="p-7">
          <h2 className="font-display text-[24px] font-semibold tracking-tight">
            Customize this class
          </h2>
          <p className="text-muted mt-1 text-[14px]">Only you see the colour and the picture.</p>

          <h3 className="mt-6 text-[14px] font-semibold">Colour</h3>
          <div className="mt-3 flex flex-wrap items-center gap-2.5">
            {Object.entries(COLOURS).map(([hex, name]) => (
              <button
                key={hex}
                type="button"
                aria-label={name}
                title={name}
                aria-pressed={hex === colour}
                onClick={() => onColour(hex)}
                style={{ backgroundColor: hex }}
                className={cn(
                  "outline-foreground size-9 rounded-full outline-offset-2 focus-visible:outline-2",
                  hex === colour && "outline-2",
                )}
              />
            ))}
            <label
              className={cn(
                "border-border outline-foreground flex h-9 cursor-pointer items-center gap-2 rounded-full border pr-4 pl-1.5 text-[13px] font-medium outline-offset-2 focus-within:outline-2",
                isOwnColour && "outline-2",
              )}
            >
              <input
                type="color"
                value={colour}
                onChange={(e) => onColour(e.target.value)}
                className="size-6 cursor-pointer appearance-none rounded-full border-0 bg-transparent p-0 [&::-moz-color-swatch]:rounded-full [&::-moz-color-swatch]:border-0 [&::-webkit-color-swatch]:rounded-full [&::-webkit-color-swatch]:border-0 [&::-webkit-color-swatch-wrapper]:p-0"
              />
              Any colour
            </label>
          </div>

          <h3 className="mt-7 text-[14px] font-semibold">Banner picture</h3>
          <div className="mt-3 flex flex-wrap gap-2">
            <Pick on={picture.kind === "own"} onClick={() => file.current?.click()}>
              {picture.kind === "own" ? "Change your picture" : "Upload your own"}
            </Pick>
            <Pick
              on={picture.kind === "jaguar"}
              onClick={() => setProblem(savePicture(classId, ""))}
            >
              Jaguar&apos;s photo
            </Pick>
            <Pick
              on={picture.kind === "none"}
              onClick={() => setProblem(savePicture(classId, NO_PICTURE))}
            >
              No picture
            </Pick>
          </div>
          <input
            ref={file}
            type="file"
            accept={PICTURE_TYPES.join(",")}
            aria-label="Banner picture"
            className="hidden"
            onChange={(e) => {
              void upload(e.target.files?.[0]);
              e.target.value = ""; // so the same file can be picked again
            }}
          />
          {problem && (
            <p role="alert" className="mt-3 text-[13px] font-medium">
              {problem}
            </p>
          )}

          <h3 className="mt-7 text-[14px] font-semibold">
            When can your mentor see your class trades?
          </h3>
          <div className="mt-3 flex flex-wrap gap-2">
            <Pick on={!waits} onClick={() => setWaiting(withChoice(waiting, classId, false))}>
              While I&apos;m in the trade
            </Pick>
            <Pick on={waits} onClick={() => setWaiting(withChoice(waiting, classId, true))}>
              After I close it
            </Pick>
          </div>
          <p className="text-muted mt-3 text-[13px] leading-relaxed">
            {waits
              ? "Your mentor sees nothing while you're in a trade. It shows up once you close it."
              : "Your mentor can follow the trade as it happens, and help you while it still counts."}
          </p>
          <div className="mt-8 flex justify-end">
            <Button className="h-11 px-6 font-semibold" onClick={() => dialog.current?.close()}>
              Done
            </Button>
          </div>
        </div>
      </dialog>
    </>
  );
}

const Pick = ({
  on,
  onClick,
  children,
}: {
  on: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) => (
  <button
    type="button"
    aria-pressed={on}
    onClick={onClick}
    className={cn(
      "h-10 rounded-full px-4 text-[13.5px] font-medium transition-colors",
      on ? "bg-foreground text-background" : "bg-surface-raised hover:bg-foreground/10",
    )}
  >
    {children}
  </button>
);
