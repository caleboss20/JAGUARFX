"use client";
/**
 * Homepage Challenges, laid out like the firms' own pages: pick the firm,
 * the challenge and the account size, then one table of the rules, a
 * column per phase. Every number comes from the app's presets.
 *
 *   - Tags on the challenges are worked out from the rules (lowest fee,
 *     highest leverage...), so they're always true.
 *   - The Funded column is lifted, where the money is.
 *   - Amounts roll to their new value when you switch (0.35 s).
 *   - Phones get one card per phase instead of a wide table.
 */
import { useEffect, useRef, useState } from "react";
import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import {
  PRESETS,
  feeText,
  leverageText,
  sizesFor,
  type ChallengePreset,
  type FirmId,
} from "@/features/challenge/rules";

const FIRMS: { id: FirmId; name: string }[] = [
  { id: "equity-edge", name: "Equity Edge" },
  { id: "ftmo", name: "FTMO" },
];

const k = (n: number) => (n >= 1000 ? `${n / 1000}K` : String(n));

/** One true tag per challenge, from its own rules (compared with the firm's others). */
function tagsFor(presets: ChallengePreset[]): Record<string, string> {
  const out: Record<string, string> = {};
  const fee = (p: ChallengePreset) => p.fees[10_000] ?? Infinity;
  const put = (p: ChallengePreset | undefined, t: string) => {
    if (p && !out[p.id]) out[p.id] = t;
  };
  put(
    presets.find((p) => p.steps === 0),
    "No target",
  );
  put([...presets].sort((a, b) => fee(a) - fee(b))[0], "Lowest fee");
  put([...presets].sort((a, b) => b.leverage - a.leverage)[0], "Highest leverage");
  put([...presets].sort((a, b) => b.maxLossPct - a.maxLossPct)[0], "Widest loss limit");
  return out;
}

function Pills<T extends string | number>({
  options,
  value,
  onChange,
  label,
  size = "md",
}: {
  options: { id: T; label: string; tag?: string }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
  size?: "lg" | "md";
}) {
  const tagged = options.some((o) => o.tag);
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cn("flex flex-wrap justify-center gap-1.5 sm:gap-2", tagged && "gap-y-5 pt-3")}
    >
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          role="radio"
          aria-checked={o.id === value}
          onClick={() => onChange(o.id)}
          className={cn(
            "relative rounded-xl border font-semibold transition-colors",
            size === "lg"
              ? "h-12 px-6 text-[16px]"
              : "h-10 px-2.5 text-[13.5px] sm:px-4 sm:text-[14.5px]",
            o.id === value
              ? "border-brand bg-brand text-white"
              : "border-border bg-surface hover:border-foreground/30",
          )}
        >
          {o.tag && (
            <span className="border-border bg-surface text-foreground absolute -top-2.5 left-1/2 -translate-x-1/2 rounded-full border px-2 py-px text-[10.5px] font-semibold whitespace-nowrap">
              {o.tag}
            </span>
          )}
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function ChallengePicker() {
  const [firm, setFirm] = useState<FirmId>("equity-edge");
  const presets = PRESETS.filter((p) => p.firm === firm);
  const tags = tagsFor(presets);
  const [presetId, setPresetId] = useState(presets[0].id);
  const preset = presets.find((p) => p.id === presetId) ?? presets[0];
  const sizes = sizesFor(preset);
  const [size, setSize] = useState(10_000);
  const sz = sizes.includes(size) ? size : sizes[0];

  const pickFirm = (f: FirmId) => {
    setFirm(f);
    setPresetId(PRESETS.find((p) => p.firm === f)!.id);
  };

  return (
    <div className="mx-auto mt-12 max-w-4xl">
      <div className="space-y-4">
        <Pills
          label="Firm"
          size="lg"
          value={firm}
          onChange={pickFirm}
          options={FIRMS.map((f) => ({ id: f.id, label: f.name }))}
        />
        <Pills
          label="Challenge"
          value={preset.id}
          onChange={setPresetId}
          options={presets.map((p) => ({ id: p.id, label: p.name, tag: tags[p.id] }))}
        />
        <Pills
          label="Account size"
          value={sz}
          onChange={setSize}
          options={sizes.map((s) => ({ id: s, label: k(s) }))}
        />
      </div>
      <Rules p={preset} size={sz} />
      <div className="mt-8 flex flex-col items-center gap-3">
        <Link
          href="/challenges"
          className="bg-brand flex h-13 items-center gap-2 rounded-xl px-7 text-[16px] font-semibold text-white transition-transform hover:-translate-y-px"
        >
          Practise this challenge free <ArrowRight className="size-4" />
        </Link>
        <p className="text-muted text-center text-[13.5px]">
          Rules checked {preset.checked}. Not affiliated with {preset.firmName}.
        </p>
        <p className="mt-2 max-w-2xl text-center text-[14.5px] leading-6">
          <span className="font-semibold">Practice only.</span> Jaguar is not a prop firm.
          Everything here is practice money: we don&apos;t give funding or pay out any profits. We
          help you practise a firm&apos;s challenge for free, before you buy the real one from the
          firm.
        </p>
      </div>
    </div>
  );
}

/** A dollar amount that rolls to its new value (digits only move: safe with reduced motion). */
function Roll({ value }: { value: number }) {
  const [shown, setShown] = useState(value);
  const last = useRef(value);
  useEffect(() => {
    const from = last.current;
    last.current = value;
    if (from === value) return;
    const start = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / 350);
      setShown(Math.round(from + (value - from) * (1 - Math.pow(1 - t, 3))));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return <>${shown.toLocaleString("en-US")}</>;
}

function Rules({ p, size }: { p: ChallengePreset; size: number }) {
  const phases = [...Array.from({ length: p.steps }, (_, i) => `Phase ${i + 1}`), "Funded"];
  const funded = (i: number) => i === phases.length - 1;
  const pct = (n: number) => (
    <>
      {n}%{" "}
      <span className="text-muted font-medium">
        (<Roll value={(n / 100) * size} />)
      </span>
    </>
  );
  const rows: [string, (i: number) => React.ReactNode][] = [
    ["Profit target", (i) => (funded(i) ? "None" : pct(p.targets[i]))],
    ["Minimum trading days", (i) => (funded(i) ? "None" : `${p.minDays} days`)],
    ["Maximum daily loss", () => pct(p.dailyLossPct)],
    [`Maximum loss${p.maxLossType === "trailing" ? " (trailing)" : ""}`, () => pct(p.maxLossPct)],
    ["Trading period", () => "Unlimited"],
    ["Leverage", () => leverageText(p)],
    ["Your profit share", (i) => (funded(i) ? (p.rewardSplit ?? "—") : "—")],
  ];
  const lift = "bg-foreground/[0.045]";

  return (
    <>
      {/* Tablets and up: one table, the Funded column lifted */}
      <div className="border-border bg-surface mt-8 hidden overflow-hidden rounded-3xl border sm:block">
        <table className="w-full text-[15.5px]">
          <thead>
            <tr>
              <th className="px-6 py-5 text-left">
                <span className="text-muted block text-[13px] font-semibold tracking-wide uppercase">
                  {p.firmName} {p.name}
                </span>
                <span className="mt-1 block text-[30px] leading-none font-bold tracking-tight tabular-nums">
                  <Roll value={size} />
                </span>
                <span className="mt-2 block text-[14px] font-semibold">
                  At {p.firmName}: {feeText(p, size)} <span className="text-muted">·</span>{" "}
                  <span className="text-brand">Here: free</span>
                </span>
              </th>
              {phases.map((ph, i) => (
                <th
                  key={ph}
                  className={cn(
                    "px-4 py-5 text-center text-[16px] font-semibold",
                    funded(i) && cn("text-brand rounded-t-2xl", lift),
                  )}
                >
                  {ph}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(([label, cell], r) => (
              <tr key={label} className="border-border border-t">
                <td className="text-muted px-6 py-4">{label}</td>
                {phases.map((ph, i) => (
                  <td
                    key={ph}
                    className={cn(
                      "px-4 py-4 text-center font-semibold tabular-nums",
                      funded(i) && lift,
                      funded(i) && r === rows.length - 1 && "rounded-b-2xl",
                    )}
                  >
                    {cell(i)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Phones: one card per phase */}
      <div className="mt-8 space-y-3 sm:hidden">
        <div className="text-center">
          <p className="text-muted text-[13px] font-semibold tracking-wide uppercase">
            {p.firmName} {p.name}
          </p>
          <p className="mt-1 text-[30px] leading-none font-bold tracking-tight tabular-nums">
            <Roll value={size} />
          </p>
          <p className="mt-2 text-[14px] font-semibold">
            At {p.firmName}: {feeText(p, size)} <span className="text-muted">·</span>{" "}
            <span className="text-brand">Here: free</span>
          </p>
        </div>
        {phases.map((ph, i) => (
          <div
            key={ph}
            className={cn("border-border rounded-2xl border p-5", funded(i) ? lift : "bg-surface")}
          >
            <p className={cn("text-[17px] font-semibold", funded(i) && "text-brand")}>{ph}</p>
            <dl className="mt-3 space-y-2.5">
              {rows.map(([label, cell]) => (
                <div key={label} className="flex justify-between gap-3 text-[14.5px]">
                  <dt className="text-muted">{label}</dt>
                  <dd className="text-right font-semibold tabular-nums">{cell(i)}</dd>
                </div>
              ))}
            </dl>
          </div>
        ))}
      </div>
    </>
  );
}
