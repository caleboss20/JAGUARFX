"use client";
/**
 * The ready certificate (IDEAS 6c): after 3 passes in a row on one
 * challenge. Thin amber bar, Jaguar mark, the name in a serif, what was
 * passed, an amber seal (white on amber), four facts and the fine print.
 * "Print or save as PDF" prints only the certificate.
 */
import { useEffect, useState } from "react";
import { Printer, X } from "lucide-react";
import { useProfile } from "@/features/auth/profile";
import { JaguarMark } from "@/components/brand/jaguar-mark";
import { money } from "../rules";
import { READY_AFTER, type Readiness } from "../readiness";

const NAME_KEY = "jaguar-certificate-name";

export function Certificate({ r, onClose }: { r: Readiness; onClose: () => void }) {
  const profile = useProfile();
  const [name, setName] = useState("");
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read once from this device
    setName(localStorage.getItem(NAME_KEY) || profile?.name || "");
  }, [profile?.name]);
  const last = r.streakTries.at(-1);
  const size = last?.size ?? 10_000;
  const days = r.streakTries.reduce((n, t) => n + t.days, 0);
  const id = `JG-${r.preset.id.toUpperCase()}-${(last?.since ?? 0).toString(36).toUpperCase().slice(-6)}`;
  const date = new Date(last?.since ?? 0).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Your challenge certificate"
      className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-black/60 p-4"
      onClick={onClose}
    >
      <style>{`@media print { body * { visibility: hidden !important; } #jaguar-certificate, #jaguar-certificate * { visibility: visible !important; } #jaguar-certificate { position: fixed; inset: 0; margin: auto; box-shadow: none; -webkit-print-color-adjust: exact; print-color-adjust: exact; } @page { size: A4 landscape; margin: 0; } }`}</style>
      <div
        className="w-full"
        style={{ maxWidth: "min(60rem, calc((100dvh - 6rem) * 1.414))" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <label className="flex min-w-0 flex-1 items-center gap-2 rounded-lg bg-white/95 px-3 text-[13px] text-[#0b1220]">
            Name on the certificate
            <input
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                localStorage.setItem(NAME_KEY, e.target.value);
              }}
              placeholder="Your name"
              className="h-10 min-w-0 flex-1 bg-transparent font-semibold outline-none"
            />
          </label>
          <button
            type="button"
            onClick={() => window.print()}
            className="flex h-10 items-center gap-2 rounded-lg bg-white px-4 text-[13.5px] font-semibold text-[#0b1220]"
          >
            <Printer className="size-4" /> Print or save as PDF
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="grid size-10 place-items-center rounded-lg bg-white text-[#0b1220]"
          >
            <X className="size-4" />
          </button>
        </div>

        <article
          id="jaguar-certificate"
          className="[container-type:inline-size] relative aspect-[1.414] w-full overflow-hidden rounded-[2.2cqw] bg-[#0c0a07] text-white shadow-2xl"
        >
          {/* Warm glow and the gold sweeping lines */}
          <div
            aria-hidden
            className="absolute inset-0 bg-[radial-gradient(60%_55%_at_50%_42%,#2a1f0c_0%,transparent_70%),radial-gradient(45%_40%_at_100%_0%,#3a2a0e_0%,transparent_70%),radial-gradient(45%_40%_at_0%_100%,#2e220c_0%,transparent_70%)]"
          />
          <GoldLines />
          {/* Jaguar rosettes, like the homepage backdrop: strongest in the corners */}
          <Rosettes />
          <div className="absolute inset-[2.2cqw] rounded-[1.4cqw] border border-[#d4a64a]/35" />

          <div className="relative flex h-full flex-col items-center px-[9cqw] pt-[5cqw] pb-[4cqw] text-center">
            <p className="flex items-center gap-[1cqw] text-[2.3cqw] font-semibold tracking-[0.04em]">
              <JaguarMark className="size-[3.6cqw] text-[#f5b942]" /> jaguar
            </p>

            <p className="mt-[5.2cqw] text-[1.55cqw] font-medium tracking-[0.42em] text-[#e9d3a0] uppercase">
              Certificate of readiness
            </p>
            <p className="mt-[1.2cqw] text-[1.45cqw] tracking-[0.2em] text-white/70 uppercase">
              Proudly awarded to
            </p>
            <p className="mt-[1.4cqw] bg-gradient-to-b from-[#fff3cf] via-[#f5c96a] to-[#c98f2a] bg-clip-text font-serif text-[6.6cqw] leading-none font-semibold text-transparent">
              {name || "Your name"}
            </p>
            <span className="mt-[1.8cqw] h-px w-[34cqw] bg-gradient-to-r from-transparent via-[#d4a64a] to-transparent" />
            <p className="mt-[1.8cqw] max-w-[66cqw] text-[1.75cqw] leading-[1.6] text-white/85">
              for passing the {r.preset.firmName} {r.preset.name} challenge rules on a {money(size)}{" "}
              account {READY_AFTER} times in a row, without breaking a single rule. The patience and
              discipline of a funded trader.
            </p>

            <dl className="mt-[3cqw] grid w-full max-w-[70cqw] grid-cols-4 divide-x divide-[#d4a64a]/30">
              <Fact label="Account size" value={money(size)} />
              <Fact label="Passes in a row" value={`${r.streak} of ${READY_AFTER}`} />
              <Fact label="Tries in all" value={String(r.tries)} />
              <Fact label="Trading days" value={String(days)} />
            </dl>

            <div className="mt-auto grid w-full grid-cols-[1fr_auto_1fr] items-end gap-[4cqw]">
              <div>
                <p className="text-[1.9cqw] font-semibold">{date}</p>
                <span className="mt-[0.6cqw] block h-px bg-[#d4a64a]/50" />
                <p className="mt-[0.6cqw] text-[1.2cqw] tracking-[0.2em] text-white/60 uppercase">
                  Date
                </p>
              </div>
              <Seal />
              <div>
                <p className="font-serif text-[2.6cqw] leading-none text-[#f5c96a] italic">
                  Jaguar
                </p>
                <span className="mt-[0.6cqw] block h-px bg-[#d4a64a]/50" />
                <p className="mt-[0.6cqw] text-[1.2cqw] tracking-[0.2em] text-white/60 uppercase">
                  {id}
                </p>
              </div>
            </div>
            <p className="mt-[2cqw] text-[1.05cqw] text-white/45">
              Practice with simulated money. Rules as of {r.preset.checked}, from {r.preset.source}.
              Not affiliated with or endorsed by {r.preset.firmName}. Not a guarantee of passing.
            </p>
          </div>
        </article>
      </div>
    </div>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="px-[1cqw]">
      <dd className="tabular text-[2.9cqw] leading-tight font-bold">{value}</dd>
      <dt className="mt-[0.4cqw] text-[1.2cqw] tracking-[0.14em] text-[#e9d3a0]/80 uppercase">
        {label}
      </dt>
    </div>
  );
}

/** Gold medal, white inside (white on gold): "Ready, 3 of 3". */
function Seal() {
  return (
    <div className="relative grid size-[13cqw] place-items-center">
      <svg viewBox="0 0 100 100" className="absolute inset-0 size-full" aria-hidden>
        <defs>
          <linearGradient id="cert-gold" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#fbe3a2" />
            <stop offset="0.45" stopColor="#e0a53a" />
            <stop offset="1" stopColor="#9c6a17" />
          </linearGradient>
        </defs>
        {/* Scalloped rim */}
        <path
          d={
            Array.from({ length: 48 }, (_, i) => {
              const a = (i / 48) * Math.PI * 2;
              const rr = i % 2 ? 46 : 49.5;
              return `${i ? "L" : "M"}${(50 + Math.cos(a) * rr).toFixed(2)} ${(50 + Math.sin(a) * rr).toFixed(2)}`;
            }).join(" ") + "Z"
          }
          fill="url(#cert-gold)"
        />
        <circle
          cx="50"
          cy="50"
          r="38"
          fill="none"
          stroke="#fff"
          strokeOpacity="0.55"
          strokeWidth="1"
        />
        <circle
          cx="50"
          cy="50"
          r="34"
          fill="none"
          stroke="#fff"
          strokeOpacity="0.3"
          strokeWidth="0.6"
          strokeDasharray="1.5 2"
        />
      </svg>
      <div className="relative text-center text-white">
        <JaguarMark className="mx-auto size-[3.4cqw] text-white" />
        <p className="text-[1.9cqw] leading-tight font-bold tracking-[0.08em] uppercase">Ready</p>
        <p className="text-[1.1cqw] font-semibold">
          {READY_AFTER} of {READY_AFTER} passes
        </p>
      </div>
    </div>
  );
}

/** Thin gold curves sweeping across the corners. */
function GoldLines() {
  const curves = [
    "M-20 150 C 120 60, 220 260, 380 120 S 620 -40, 700 40",
    "M-20 180 C 140 90, 240 300, 400 150 S 640 -10, 720 70",
    "M1020 520 C 880 610, 780 420, 620 560 S 380 740, 300 660",
    "M1020 560 C 860 650, 760 460, 600 600 S 360 780, 280 700",
  ];
  return (
    <svg
      viewBox="0 0 1000 707"
      preserveAspectRatio="none"
      className="absolute inset-0 size-full"
      aria-hidden
    >
      <defs>
        <linearGradient id="cert-line" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#d4a64a" stopOpacity="0" />
          <stop offset="0.5" stopColor="#f0c565" stopOpacity="0.85" />
          <stop offset="1" stopColor="#d4a64a" stopOpacity="0" />
        </linearGradient>
      </defs>
      {curves.map((d) => (
        <path key={d} d={d} fill="none" stroke="url(#cert-line)" strokeWidth="1.4" />
      ))}
    </svg>
  );
}

/**
 * Jaguar rosettes (broken rings with a spot), the same shapes as the
 * homepage backdrop, in gold: bold in the corners, fading towards the
 * middle so the words stay clear. Fixed numbers, so it's the same every time.
 */
const ROSETTES = (() => {
  let seed = 41;
  const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const out: {
    d: string[];
    spot?: { cx: number; cy: number; rx: number; ry: number; rot: number };
    a: number;
    w: number;
  }[] = [];
  // Five, placed by hand: left, right and along the bottom, clear of the words.
  const SPOTS = [
    { x: 70, y: 250, r: 40 },
    { x: 120, y: 560, r: 30 },
    { x: 935, y: 300, r: 44 },
    { x: 880, y: 600, r: 32 },
    { x: 330, y: 680, r: 24 },
  ];
  for (const { x, y, r } of SPOTS) {
    const rot = rand() * Math.PI * 2;
    const pieces = 3 + Math.floor(rand() * 3);
    const d: string[] = [];
    let a0 = 0;
    for (let i = 0; i < pieces; i++) {
      const len = ((Math.PI * 2) / pieces) * (0.45 + rand() * 0.3);
      const pts: string[] = [];
      for (let t = 0; t <= 10; t++) {
        const ang = a0 + (len * t) / 10;
        const ex = r * Math.cos(ang);
        const ey = r * 0.82 * Math.sin(ang);
        const px = x + ex * Math.cos(rot) - ey * Math.sin(rot);
        const py = y + ex * Math.sin(rot) + ey * Math.cos(rot);
        pts.push(`${t ? "L" : "M"}${px.toFixed(1)} ${py.toFixed(1)}`);
      }
      d.push(pts.join(" "));
      a0 += (Math.PI * 2) / pieces + (rand() - 0.5) * 0.3;
    }
    out.push({
      d,
      spot:
        rand() < 0.7
          ? {
              cx: +x.toFixed(1),
              cy: +y.toFixed(1),
              rx: +(r * 0.24).toFixed(1),
              ry: +(r * 0.2).toFixed(1),
              rot: +((rot * 180) / Math.PI).toFixed(1),
            }
          : undefined,
      a: 0.32,
      w: +(r * 0.42).toFixed(1),
    });
  }
  return out;
})();

function Rosettes() {
  return (
    <svg viewBox="0 0 1000 707" className="absolute inset-0 size-full" aria-hidden>
      <defs>
        <linearGradient id="cert-ros" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#f7d27a" />
          <stop offset="1" stopColor="#c8891f" />
        </linearGradient>
      </defs>
      {ROSETTES.map((ro, i) => (
        <g key={i} opacity={ro.a} stroke="url(#cert-ros)" fill="url(#cert-ros)">
          {ro.d.map((d, j) => (
            <path key={j} d={d} fill="none" strokeWidth={ro.w} strokeLinecap="round" />
          ))}
          {ro.spot && (
            <ellipse
              cx={ro.spot.cx}
              cy={ro.spot.cy}
              rx={ro.spot.rx}
              ry={ro.spot.ry}
              transform={`rotate(${ro.spot.rot} ${ro.spot.cx} ${ro.spot.cy})`}
              stroke="none"
            />
          )}
        </g>
      ))}
    </svg>
  );
}
