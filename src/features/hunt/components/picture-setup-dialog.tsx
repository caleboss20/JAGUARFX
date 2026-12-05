"use client";
/**
 * "Add from a picture": show Hunt a screenshot of your setup (a liquidity
 * sweep, a breakout), say what it shows and where to watch, and Hunt waits
 * for that event on the live chart. The free version: nothing reads the
 * picture for you; it stays in your own data and appears on the alert, so
 * you can compare it with the chart right now.
 */
import { ImagePlus, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { MARKETS, TRADE_INTERVALS } from "@/features/market/symbols";
import { cn } from "@/lib/utils";
import {
  PICTURE_TRIGGERS,
  setupName,
  triggerText,
  type Direction,
  type PictureTrigger,
} from "../hunt";
import { addPictureSetup } from "../hunt-store";
import { watchable } from "./hunt-watcher";

const TRIGGER_LABEL: Record<PictureTrigger, string> = {
  "sweep-high": "Sweep of a high",
  "sweep-low": "Sweep of a low",
  "break-high": "Break of a high",
  "break-low": "Break of a low",
};
/** The usual trade for each event (you can change it). */
const USUAL: Record<PictureTrigger, Direction> = {
  "sweep-high": "short",
  "sweep-low": "long",
  "break-high": "long",
  "break-low": "short",
};
const INTERVALS = TRADE_INTERVALS.filter((i) => watchable(i.value));

/** Resize to at most 720px wide and re-encode as JPEG (about 50 KB). */
function shrinkImage(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, 720 / img.width);
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      canvas.getContext("2d")!.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL("image/jpeg", 0.72));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("bad image"));
    };
    img.src = url;
  });
}

export function PictureSetupDialog({
  open,
  onClose,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  onSaved: (id: string) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [image, setImage] = useState<string | null>(null);
  const [trigger, setTrigger] = useState<PictureTrigger>("sweep-high");
  const [direction, setDirection] = useState<Direction>("short");
  const [symbol, setSymbol] = useState("BTCUSDT");
  const [interval, setTf] = useState("15m");
  const [name, setName] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  const take = async (file: Blob | null | undefined) => {
    if (!file || !file.type.startsWith("image/")) {
      setError("That isn't a picture. Use a PNG or JPG screenshot.");
      return;
    }
    try {
      setImage(await shrinkImage(file));
      setError(null);
    } catch {
      setError("Jaguar couldn't open that picture. Try another screenshot.");
    }
  };

  // Paste a screenshot straight from the clipboard (Ctrl+V).
  useEffect(() => {
    if (!open) return;
    const onPaste = (e: ClipboardEvent) => {
      const item = [...(e.clipboardData?.items ?? [])].find((i) => i.type.startsWith("image/"));
      if (item) void take(item.getAsFile());
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [open]);

  const reset = () => {
    setImage(null);
    setName("");
    setNote("");
    setError(null);
  };

  const save = () => {
    if (!image) return setError("Add the picture first.");
    const s = addPictureSetup({ image, symbol, interval, trigger, direction, name, note });
    if (!s) {
      setError(
        "Your browser has no room left to keep this picture. Delete an old setup, or use a smaller screenshot.",
      );
      return;
    }
    reset();
    onSaved(s.id);
  };

  const pill = (active: boolean) =>
    cn(
      "h-9 rounded-md border px-3 text-[12.5px] font-medium transition-colors",
      active ? "border-brand bg-brand text-white" : "border-border hover:bg-foreground/5",
    );

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onCancel={onClose}
      aria-labelledby="pic-setup-title"
      className="bg-surface text-foreground border-border m-auto w-[min(640px,calc(100vw-2rem))] rounded-xl border p-0 backdrop:bg-black/50"
    >
      <div className="flex items-start gap-3 px-5 pt-4">
        <div className="flex-1">
          <h2 id="pic-setup-title" className="text-[16px] font-semibold tracking-tight">
            Add a setup from a picture
          </h2>
          <p className="text-muted mt-0.5 text-[12.5px] leading-snug">
            Show Hunt an example, tell it what the picture shows, and it watches for that on the
            live chart.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="text-muted hover:text-foreground grid size-7 place-items-center rounded"
        >
          <X className="size-4" />
        </button>
      </div>

      <div className="max-h-[70vh] space-y-4 overflow-y-auto px-5 py-4">
        {/* 1. The picture */}
        <Step n={1} title="The picture">
          {image ? (
            <div className="relative">
              {/* eslint-disable-next-line @next/next/no-img-element -- a local data URL */}
              <img
                src={image}
                alt="Your setup"
                className="border-border max-h-56 w-full rounded-lg border object-contain"
              />
              <button
                type="button"
                onClick={() => setImage(null)}
                className="border-border bg-surface hover:bg-foreground/5 absolute top-2 right-2 rounded-md border px-2 py-1 text-[11.5px] font-medium"
              >
                Change
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                void take(e.dataTransfer.files[0]);
              }}
              className={cn(
                "flex h-36 w-full flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed text-[13px] transition-colors",
                dragging ? "border-brand bg-brand/5" : "border-border hover:bg-foreground/[0.03]",
              )}
            >
              <ImagePlus className="text-muted size-6" />
              <span className="font-medium">Choose a screenshot, drop it here, or paste it</span>
              <span className="text-muted text-[11.5px]">
                PNG or JPG. It stays in your own data.
              </span>
            </button>
          )}
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              void take(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </Step>

        {/* 2. What it shows */}
        <Step n={2} title="What does the picture show?">
          <div className="flex flex-wrap gap-2">
            {PICTURE_TRIGGERS.map((t) => (
              <button
                key={t}
                type="button"
                aria-pressed={trigger === t}
                onClick={() => {
                  setTrigger(t);
                  setDirection(USUAL[t]);
                }}
                className={pill(trigger === t)}
              >
                {TRIGGER_LABEL[t]}
              </button>
            ))}
          </div>
          <p className="text-muted mt-2 text-[12px]">{triggerText(trigger)}</p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="text-[12.5px]">Then you</span>
            {(["short", "long"] as const).map((d) => (
              <button
                key={d}
                type="button"
                aria-pressed={direction === d}
                onClick={() => setDirection(d)}
                className={pill(direction === d)}
              >
                {d === "short" ? "Sell (short)" : "Buy (long)"}
              </button>
            ))}
          </div>
        </Step>

        {/* 3. Where to watch */}
        <Step n={3} title="Where should Hunt watch?">
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="text-[12px]">
              <span className="text-muted">Market</span>
              <select
                value={symbol}
                onChange={(e) => setSymbol(e.target.value)}
                className="border-border bg-surface mt-1 block h-9 w-full rounded-md border px-2 text-[13px]"
              >
                {MARKETS.map((m) => (
                  <option key={m.symbol} value={m.symbol}>
                    {m.displayName}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-[12px]">
              <span className="text-muted">Timeframe</span>
              <select
                value={interval}
                onChange={(e) => setTf(e.target.value)}
                className="border-border bg-surface mt-1 block h-9 w-full rounded-md border px-2 text-[13px]"
              >
                {INTERVALS.map((i) => (
                  <option key={i.value} value={i.value}>
                    {i.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <p className="text-muted mt-2 text-[12px]">
            Use the timeframe the picture was taken on. Hunt checks every closed candle there.
          </p>
        </Step>

        {/* 4. Name and note */}
        <Step n={4} title="Name it (optional)">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={setupName(trigger, direction)}
            maxLength={60}
            className="border-border bg-surface focus:border-brand h-9 w-full rounded-md border px-2.5 text-[13px] outline-none"
          />
          <textarea
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="A note for yourself, e.g. only in the London session, wait for a retest"
            maxLength={200}
            rows={2}
            className="border-border bg-surface focus:border-brand mt-2 w-full resize-none rounded-md border px-2.5 py-2 text-[13px] outline-none"
          />
        </Step>

        <p className="border-border text-muted rounded-lg border px-3 py-2 text-[12px] leading-relaxed">
          Good to know: Hunt doesn&apos;t read the picture itself. It watches for the event you
          picked, so it may also spot ones that look different from your example. Each alert shows
          your picture next to the chart, so you decide if it&apos;s really the same.
        </p>
        {error && (
          <p role="alert" className="text-loss text-[12.5px] font-medium">
            {error}
          </p>
        )}
      </div>

      <div className="border-border flex justify-end gap-2 border-t px-5 py-3">
        <button
          type="button"
          onClick={onClose}
          className="border-border hover:bg-foreground/5 h-9 rounded-md border px-3.5 text-[13px] font-medium"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={save}
          disabled={!image}
          className="bg-brand text-brand-foreground h-9 rounded-md px-4 text-[13px] font-semibold hover:opacity-90 disabled:opacity-50"
        >
          Start watching
        </button>
      </div>
    </dialog>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <section>
      <p className="mb-2 flex items-center gap-2 text-[13px] font-semibold">
        <span className="bg-brand grid size-5 place-items-center rounded-full text-[11px] text-white">
          {n}
        </span>
        {title}
      </p>
      {children}
    </section>
  );
}
