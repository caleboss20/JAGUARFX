"use client";
/**
 * Click a small picture to see it big: a full-screen view with the next and
 * previous pictures (arrow keys too). Esc, the X or a click outside closes it.
 */
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { useEffect } from "react";
import { createPortal } from "react-dom";

export function PictureViewer({
  pictures,
  index,
  onIndex,
  onClose,
}: {
  pictures: string[];
  index: number;
  onIndex: (i: number) => void;
  onClose: () => void;
}) {
  const n = pictures.length;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowRight") onIndex((index + 1) % n);
      else if (e.key === "ArrowLeft") onIndex((index - 1 + n) % n);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [index, n, onIndex, onClose]);

  const arrow =
    "absolute top-1/2 grid size-10 -translate-y-1/2 place-items-center rounded-full bg-white/10 text-white hover:bg-white/20";
  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Picture ${index + 1} of ${n}`}
      onClick={onClose}
      className="fixed inset-0 z-[80] grid place-items-center bg-black/85 p-6 md:p-12"
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- data URLs from this browser */}
      <img
        src={pictures[index]}
        alt={`Picture ${index + 1} of ${n}`}
        onClick={(e) => e.stopPropagation()}
        className="max-h-full max-w-full rounded-lg bg-white object-contain shadow-2xl"
      />
      <button
        type="button"
        onClick={onClose}
        aria-label="Close"
        className="absolute top-4 right-4 grid size-10 place-items-center rounded-full bg-white/10 text-white hover:bg-white/20"
      >
        <X className="size-5" />
      </button>
      {n > 1 && (
        <>
          <button
            type="button"
            aria-label="Previous picture"
            onClick={(e) => {
              e.stopPropagation();
              onIndex((index - 1 + n) % n);
            }}
            className={`${arrow} left-4`}
          >
            <ChevronLeft className="size-5" />
          </button>
          <button
            type="button"
            aria-label="Next picture"
            onClick={(e) => {
              e.stopPropagation();
              onIndex((index + 1) % n);
            }}
            className={`${arrow} right-4`}
          >
            <ChevronRight className="size-5" />
          </button>
          <p className="absolute bottom-4 left-1/2 -translate-x-1/2 text-[12px] text-white/70">
            {index + 1} / {n}
          </p>
        </>
      )}
    </div>,
    document.body,
  );
}
