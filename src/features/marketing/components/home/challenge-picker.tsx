"use client";
/**
 * Homepage Challenges, laid out like the firms' own pages: pick the firm,
 * the challenge and the account size, then one clean table of the rules,
 * a column per phase. Every number comes from the app's presets.
 */
import { useState } from "react";
import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import {
  PRESETS,
  feeText,
  leverageText,
  money,
  sizesFor,
  type ChallengePreset,
  type FirmId,
} from "@/features/challenge/rules";

const FIRMS: { id: FirmId; name: string }[] = [
  { id: "equity-edge", name: "Equity Edge" },
  { id: "ftmo", name: "FTMO" },
];

const k = (n: number) => (n >= 1000 ? `${n / 1000}K` : String(n));

function Pills<T extends string | number>({
  options,
  value,
  onChange,
  label,
  size = "md",
}: {
  options: { id: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
  size?: "lg" | "md";
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap justify-center gap-2">
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          role="radio"
          aria-checked={o.id === value}
          onClick={() => onChange(o.id)}
          className={cn(
            "rounded-xl border font-semibold transition-colors",
            size === "lg" ? "h-12 px-6 text-[16px]" : "h-10 px-4 text-[14.5px]",
            o.id === value
              ? "border-brand bg-brand text-white"
              : "border-border bg-surface hover:border-foreground/30",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function ChallengePicker() {
  const [firm, setFirm] = useState<FirmId>("equity-edge");
  const presets = PRESETS.filter((p) => p.firm === firm);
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
          options={presets.map((p) => ({ id: p.id, label: p.name }))}
        />
        <Pills
          label="Account size"
          value={sz}
          onChange={setSize}
          options={sizes.map((s) => ({ id: s, label: k(s) }))}
        />
      </div>
      <RulesTable p={preset} size={sz} />
      <div className="mt-8 flex flex-col items-center gap-3">
        <Link
          href="/challenges"
          className="bg-brand flex h-13 items-center gap-2 rounded-xl px-7 text-[16px] font-semibold text-white transition-transform hover:-translate-y-px"
        >
          Practise this challenge free <ArrowRight className="size-4" />
        </Link>
        <p className="text-muted text-[13.5px]">
          At {preset.firmName} this costs {feeText(preset, sz)}. Here it&apos;s free. Rules checked{" "}
          {preset.checked}. Not affiliated with {preset.firmName}.
        </p>
      </div>
    </div>
  );
}

function RulesTable({ p, size }: { p: ChallengePreset; size: number }) {
  const phases = [...Array.from({ length: p.steps }, (_, i) => `Phase ${i + 1}`), "Funded"];
  const pct = (n: number) => `${n}% (${money((n / 100) * size)})`;
  const funded = (i: number) => i === phases.length - 1;
  const rows: [string, (i: number) => string][] = [
    ["Profit target", (i) => (funded(i) ? "None" : pct(p.targets[i]))],
    ["Minimum trading days", (i) => (funded(i) ? "None" : `${p.minDays} days`)],
    ["Maximum daily loss", () => pct(p.dailyLossPct)],
    [`Maximum loss${p.maxLossType === "trailing" ? " (trailing)" : ""}`, () => pct(p.maxLossPct)],
    ["Trading period", () => "Unlimited"],
    ["Leverage", () => leverageText(p)],
    ["Your profit share", (i) => (funded(i) ? (p.rewardSplit ?? "—") : "—")],
  ];
  return (
    <div className="border-border bg-surface mt-8 overflow-x-auto rounded-3xl border">
      <table className="w-full min-w-[520px] text-[15.5px]">
        <thead>
          <tr className="border-border border-b">
            <th className="text-muted px-6 py-5 text-left text-[13px] font-semibold tracking-wide uppercase">
              {p.firmName} {p.name} · {money(size)}
            </th>
            {phases.map((ph) => (
              <th
                key={ph}
                className={cn(
                  "px-4 py-5 text-center text-[16px] font-semibold",
                  ph === "Funded" && "text-brand",
                )}
              >
                {ph}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-border divide-y">
          {rows.map(([label, cell]) => (
            <tr key={label}>
              <td className="text-muted px-6 py-4">{label}</td>
              {phases.map((ph, i) => (
                <td key={ph} className="px-4 py-4 text-center font-semibold tabular-nums">
                  {cell(i)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
