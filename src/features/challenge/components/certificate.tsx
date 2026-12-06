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
  const last = r.streakTries.at(-1);
  const size = last?.size ?? 10_000;
  const days = r.streakTries.reduce((n, t) => n + t.days, 0);
  return (
    <CertificateFrame
      onClose={onClose}
      title="Certificate of readiness"
      at={last?.since ?? 0}
      id={`JG-${r.preset.id.toUpperCase()}-${(last?.since ?? 0).toString(36).toUpperCase().slice(-6)}`}
      seal={["Ready", `${READY_AFTER} of ${READY_AFTER} passes`]}
      text={`for passing the ${r.preset.firmName} ${r.preset.name} challenge rules on a ${money(size)} account ${READY_AFTER} times in a row, without breaking a single rule. The patience and discipline of a funded trader.`}
      facts={[
        ["Account size", money(size)],
        ["Passes in a row", `${r.streak} of ${READY_AFTER}`],
        ["Tries in all", String(r.tries)],
        ["Trading days", String(days)],
      ]}
      fine={`Practice with simulated money. Rules as of ${r.preset.checked}, from ${r.preset.source}. Not affiliated with or endorsed by ${r.preset.firmName}. Not a guarantee of passing.`}
    />
  );
}

/** The certificate itself: dark and gold, the medal top right. Shared by every certificate. */
export function CertificateFrame({
  onClose,
  title,
  text,
  facts,
  seal,
  at,
  id,
  fine,
}: {
  onClose: () => void;
  title: string;
  text: string;
  facts: [string, string][];
  seal: [string, string];
  at: number;
  id: string;
  fine: string;
}) {
  const profile = useProfile();
  const [name, setName] = useState("");
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read once from this device
    setName(localStorage.getItem(NAME_KEY) || profile?.name || "");
  }, [profile?.name]);
  const date = new Date(at).toLocaleDateString("en-GB", {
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

        <CertificateArt
          printId="jaguar-certificate"
          name={name}
          title={title}
          text={text}
          facts={facts}
          seal={seal}
          date={date}
          id={id}
          fine={fine}
        />
      </div>
    </div>
  );
}

/**
 * The certificate itself, no dialog: dark and gold, the medal top right.
 * Also shown as a sample on the homepage.
 */
export function CertificateArt({
  printId,
  name,
  title,
  text,
  facts,
  seal,
  date,
  id,
  fine,
}: {
  printId?: string;
  name: string;
  title: string;
  text: string;
  facts: [string, string][];
  seal: [string, string];
  date: string;
  id: string;
  fine: string;
}) {
  return (
    <article
      id={printId}
      className="[container-type:inline-size] relative aspect-[1.414] w-full overflow-hidden rounded-[2.2cqw] bg-[#0c0a07] text-white shadow-2xl"
    >
      {/* Warm glow and the gold sweeping lines */}
      <div
        aria-hidden
        className="absolute inset-0 bg-[radial-gradient(60%_55%_at_50%_42%,#2a1f0c_0%,transparent_70%),radial-gradient(45%_40%_at_100%_0%,#3a2a0e_0%,transparent_70%),radial-gradient(45%_40%_at_0%_100%,#2e220c_0%,transparent_70%)]"
      />
      <GoldLines />
      {/* The medal, top right */}
      <div className="absolute top-[5.5%] right-[6%] drop-shadow-[0_0.8cqw_1.6cqw_rgba(0,0,0,0.5)]">
        <Seal top={seal[0]} sub={seal[1]} />
      </div>
      <div className="absolute inset-[2.2cqw] rounded-[1.4cqw] border border-[#d4a64a]/35" />

      <div className="relative flex h-full flex-col items-center px-[9cqw] pt-[5cqw] pb-[4cqw] text-center">
        <p className="flex items-center gap-[1cqw] text-[2.3cqw] font-semibold tracking-[0.04em]">
          <JaguarMark className="size-[3.6cqw] text-[#f5b942]" /> jaguar
        </p>

        <p className="mt-[5.2cqw] text-[1.55cqw] font-medium tracking-[0.42em] text-[#e9d3a0] uppercase">
          {title}
        </p>
        <p className="mt-[1.2cqw] text-[1.45cqw] tracking-[0.2em] text-white/70 uppercase">
          Proudly awarded to
        </p>
        <p className="mt-[1.4cqw] bg-gradient-to-b from-[#fff3cf] via-[#f5c96a] to-[#c98f2a] bg-clip-text font-serif text-[6.6cqw] leading-none font-semibold text-transparent">
          {name || "Your name"}
        </p>
        <span className="mt-[1.8cqw] h-px w-[34cqw] bg-gradient-to-r from-transparent via-[#d4a64a] to-transparent" />
        <p className="mt-[1.8cqw] max-w-[66cqw] text-[1.75cqw] leading-[1.6] text-white/85">
          {text}
        </p>

        <dl className="mt-[3cqw] grid w-full max-w-[70cqw] grid-cols-4 divide-x divide-[#d4a64a]/30">
          {facts.map(([label, value]) => (
            <Fact key={label} label={label} value={value} />
          ))}
        </dl>

        <div className="mt-auto grid w-full grid-cols-2 items-end gap-[16cqw] px-[4cqw]">
          <div>
            <p className="text-[1.9cqw] font-semibold">{date}</p>
            <span className="mt-[0.6cqw] block h-px bg-[#d4a64a]/50" />
            <p className="mt-[0.6cqw] text-[1.2cqw] tracking-[0.2em] text-white/60 uppercase">
              Date
            </p>
          </div>
          <div>
            <p className="font-serif text-[2.6cqw] leading-none text-[#f5c96a] italic">Jaguar</p>
            <span className="mt-[0.6cqw] block h-px bg-[#d4a64a]/50" />
            <p className="mt-[0.6cqw] text-[1.2cqw] tracking-[0.2em] text-white/60 uppercase">
              {id}
            </p>
          </div>
        </div>
        <p className="mt-[2cqw] text-[1.05cqw] text-white/45">{fine}</p>
      </div>
    </article>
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

/** Gold medal, white inside (white on gold), e.g. "Ready, 3 of 3 passes". */
function Seal({ top, sub }: { top: string; sub: string }) {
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
        <p className="text-[1.9cqw] leading-tight font-bold tracking-[0.08em] uppercase">{top}</p>
        <p className="text-[1.1cqw] font-semibold">{sub}</p>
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
