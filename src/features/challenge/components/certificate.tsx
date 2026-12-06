"use client";
/**
 * The ready certificate (IDEAS 6c): after 3 passes in a row on one
 * challenge. Thin amber bar, Jaguar mark, the name in a serif, what was
 * passed, an amber seal (white on amber), four facts and the fine print.
 * "Print or save as PDF" prints only the certificate.
 */
import { useEffect, useState } from "react";
import { Printer, ShieldCheck, X } from "lucide-react";
import { useProfile } from "@/features/auth/profile";
import { feeText, money } from "../rules";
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
      <style>{`@media print { body * { visibility: hidden !important; } #jaguar-certificate, #jaguar-certificate * { visibility: visible !important; } #jaguar-certificate { position: fixed; inset: 0; margin: auto; box-shadow: none; } }`}</style>
      <div className="w-full max-w-3xl" onClick={(e) => e.stopPropagation()}>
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
          className="relative overflow-hidden rounded-2xl bg-white text-[#0b1220] shadow-2xl"
        >
          <div className="h-2 bg-[#ffa31a]" />
          <div className="p-8 sm:p-12">
            <div className="flex items-start justify-between gap-6">
              <div>
                <p className="text-[15px] font-bold tracking-tight">jaguar</p>
                <p className="mt-1 text-[12px] tracking-[0.14em] text-[#5b6472] uppercase">
                  Challenge practice certificate
                </p>
              </div>
              <div className="text-right text-[11.5px] text-[#5b6472]">
                <p>{id}</p>
                <p>{date}</p>
              </div>
            </div>

            <div className="mt-10 flex flex-wrap items-center gap-8">
              <div className="min-w-0 flex-1">
                <p className="font-serif text-[40px] leading-tight sm:text-[46px]">
                  {name || "Your name"}
                </p>
                <p className="mt-4 max-w-xl text-[16px] leading-7 text-[#2b3340]">
                  passed the {r.preset.firmName} {r.preset.name} rules on a {money(size)} practice
                  account, {READY_AFTER} times in a row, without breaking a single rule.
                </p>
              </div>
              <div className="grid size-32 shrink-0 place-items-center rounded-full bg-[#ffa31a] text-center text-white shadow-md ring-8 ring-[#ffa31a]/20">
                <div>
                  <ShieldCheck className="mx-auto size-7" />
                  <p className="mt-1 text-[17px] font-bold">Ready</p>
                  <p className="text-[11px] font-semibold">
                    {READY_AFTER} of {READY_AFTER} passes
                  </p>
                </div>
              </div>
            </div>

            <dl className="mt-10 grid grid-cols-2 gap-6 border-t border-[#e4e7ec] pt-6 sm:grid-cols-4">
              <Fact label="Tries in all" value={String(r.tries)} />
              <Fact label="Passes in a row" value={String(r.streak)} />
              <Fact label="Trading days (3 passes)" value={String(days)} />
              <Fact label="Fees not paid" value={`${r.tries} × ${feeText(r.preset, size)}`} />
            </dl>

            <p className="mt-8 text-[11px] leading-5 text-[#5b6472]">
              Rules as of {r.preset.checked}, from {r.preset.source}. Simulated money. Not
              affiliated with or endorsed by {r.preset.firmName}. Not a guarantee of passing.
            </p>
          </div>
        </article>
      </div>
    </div>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-[11.5px] text-[#5b6472]">{label}</dt>
      <dd className="tabular mt-1 text-[20px] font-semibold">{value}</dd>
    </div>
  );
}
