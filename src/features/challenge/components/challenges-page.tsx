"use client";
/**
 * Challenges (/challenges): practise a prop-firm challenge with the firm's
 * exact rules. Pick the firm, the challenge and the size; read the rules
 * (worked out for your size) and answer a short check; then trade it on its
 * own account. Your tries are listed above, kept apart from your other
 * accounts.
 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowLeft, ArrowRight, Check, Trophy } from "lucide-react";
import { cn } from "@/lib/utils";
import { startChallenge, switchAccount } from "@/features/trade/paper-engine";
import {
  commissionText,
  feeText,
  leverageText,
  money,
  PRESETS,
  sizesFor,
  type ChallengePreset,
  type FirmId,
} from "../rules";
import { useAllChallenges, type ChallengeView } from "../use-challenge";
import { RulesCards, RulesCheck } from "./rules-briefing";
import { ChallengesGuide, IN_SHORT } from "./challenges-guide";
import { StatusTag } from "./challenge-strip";

const short = (n: number) => (n >= 1000 ? `$${n / 1000}K` : `$${n}`);

/** The firms, in the order shown, with the challenge each opens on. */
const FIRMS: { id: FirmId; name: string; first: string }[] = [
  { id: "equity-edge", name: "Equity Edge", first: "ee-2-legacy" },
  { id: "ftmo", name: "FTMO", first: "ftmo-2" },
];

/** "€89 and $59": fees not paid, per currency. */
function feesTotal(views: ChallengeView[]): string {
  const sum = { USD: 0, EUR: 0 };
  for (const v of views)
    sum[v.preset.feeCurrency ?? "USD"] += v.preset.fees[v.state.startingBalance] ?? 0;
  return [sum.USD ? money(sum.USD) : "", sum.EUR ? `€${sum.EUR.toLocaleString("en-US")}` : ""]
    .filter(Boolean)
    .join(" and ");
}

export function ChallengesPage() {
  const all = useAllChallenges();
  const [steps, setSteps] = useState<0 | 1 | 2>(2);
  const [firm, setFirm] = useState<FirmId>("equity-edge");
  const [presetId, setPresetId] = useState("ee-2-legacy");
  const [size, setSize] = useState(10_000);
  const [stage, setStage] = useState<"pick" | "rules" | "check">("pick");
  const [checked, setChecked] = useState(false);
  const [read, setRead] = useState(false);
  const router = useRouter();
  const preset = PRESETS.find((p) => p.id === presetId)!;
  const sizes = sizesFor(preset);
  const fee = feeText(preset, size);

  const choose = (p: ChallengePreset) => {
    setPresetId(p.id);
    if (!p.fees[size]) setSize(10_000);
  };

  const start = () => {
    const id = startChallenge(preset.id, size);
    if (id) router.push("/trade");
  };

  const failed = all.filter((v) => v.status === "failed");
  const notPaid = feesTotal(failed);

  return (
    <div className="mx-auto max-w-5xl space-y-8">
      <div>
        <h1 className="text-[20px] font-semibold tracking-tight">Challenges</h1>
        <p className="text-muted mt-1 max-w-2xl text-[13px] leading-relaxed">
          Practise a prop-firm challenge with the firm&apos;s exact rules and costs (same targets,
          loss limits, leverage and commission), as many times as you need. Every failed challenge
          at a firm costs the fee. Here it costs nothing, so you can learn the rules before you pay.
        </p>
      </div>

      {stage === "pick" && <ChallengesGuide />}

      {all.length > 0 && stage === "pick" && (
        <section>
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="text-[14px] font-semibold">Your challenges</h2>
            {failed.length > 0 && notPaid && (
              <p className="text-muted text-[12px]">
                {failed.length} {failed.length === 1 ? "try" : "tries"} failed here. At the firm
                that&apos;s <b className="text-foreground">{notPaid}</b> in fees you didn&apos;t pay
                to learn it.
              </p>
            )}
          </div>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {all.map((v) => (
              <TryCard key={v.info.id} v={v} />
            ))}
          </div>
        </section>
      )}

      {stage === "pick" && (
        <section>
          <h2 className="text-[14px] font-semibold">Start a challenge</h2>
          <div className="mt-3 flex flex-wrap items-center gap-2" role="group" aria-label="Firm">
            {FIRMS.map((f) => (
              <button
                key={f.id}
                type="button"
                aria-pressed={firm === f.id}
                onClick={() => {
                  setFirm(f.id);
                  const first = PRESETS.find((p) => p.id === f.first)!;
                  setSteps(first.steps);
                  choose(first);
                }}
                className={cn(
                  "rounded-md border px-3 py-1.5 text-[12.5px] font-semibold transition-colors",
                  firm === f.id
                    ? "bg-foreground text-background border-foreground"
                    : "border-border hover:bg-foreground/5",
                )}
              >
                {f.name}
              </button>
            ))}
          </div>

          <div className="bg-surface-raised mt-4 inline-flex rounded-lg p-1">
            {([2, 1, 0] as const)
              .filter((n) => PRESETS.some((p) => p.firm === firm && p.steps === n))
              .map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => {
                    setSteps(n);
                    const first =
                      PRESETS.find(
                        (p) => p.firm === firm && p.steps === n && p.style === preset.style,
                      ) ?? PRESETS.find((p) => p.firm === firm && p.steps === n);
                    if (first) choose(first);
                  }}
                  className={cn(
                    "h-8 rounded-md px-4 text-[12.5px] font-medium",
                    steps === n ? "bg-surface shadow-sm" : "text-muted hover:text-foreground",
                  )}
                >
                  {n === 0 ? "Instant" : `${n}-Step`}
                </button>
              ))}
          </div>

          <div className="mt-3 grid gap-3 md:grid-cols-3">
            {PRESETS.filter((p) => p.firm === firm && p.steps === steps).map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => choose(p)}
                aria-pressed={p.id === presetId}
                className={cn(
                  "bg-surface rounded-lg border p-4 text-left transition-colors",
                  p.id === presetId
                    ? "border-brand ring-brand ring-1"
                    : "border-border hover:border-foreground/30",
                )}
              >
                <p className="flex items-center justify-between gap-2 text-[14px] font-semibold">
                  <span className="flex flex-wrap items-center gap-2">
                    {p.name}
                    {(p.id === "ee-2-legacy" || p.id === "ftmo-2") && (
                      <span className="bg-brand rounded px-1.5 py-px text-[10px] font-semibold text-white">
                        Best first challenge
                      </span>
                    )}
                  </span>
                  {p.id === presetId && <Check className="text-brand-ink size-4 shrink-0" />}
                </p>
                <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1.5 text-[12px]">
                  <Fact
                    label="Profit target"
                    value={
                      p.targets.length
                        ? p.targets.map((t) => `${t}%`).join(" → ")
                        : "None: funded now"
                    }
                  />
                  <Fact label="Max daily loss" value={`${p.dailyLossPct}%`} />
                  <Fact label="Max loss" value={`${p.maxLossPct}% ${p.maxLossType}`} />
                  <Fact label="Min. trading days" value={p.minDays ? String(p.minDays) : "None"} />
                  {p.consistencyPct && (
                    <Fact label="Best day" value={`max ${p.consistencyPct}% of profit`} />
                  )}
                  <Fact label="Leverage" value={leverageText(p)} />
                  <Fact label="Commission" value={commissionText(p)} />
                  <Fact
                    label="News"
                    value={
                      p.steps === 0 && p.newsMinutesFunded
                        ? `${p.newsMinutesFunded} min each side`
                        : p.newsMinutesEachSide
                          ? `${p.newsMinutesEachSide} min each side`
                          : p.newsMinutesFunded
                            ? `Free (${p.newsMinutesFunded} min each side once funded)`
                            : "Free"
                    }
                  />
                  <Fact label="Fee back" value={p.feeRefunded ? "With 1st reward" : "No"} />
                  {p.rewardSplit && <Fact label="Your share" value={p.rewardSplit} />}
                </dl>
                <p className="text-muted border-border mt-3 border-t pt-2 text-[11.5px] leading-snug">
                  {IN_SHORT[p.id]}
                </p>
              </button>
            ))}
          </div>

          <p className="text-muted mt-5 mb-2 text-[12px] font-medium">Account size</p>
          <div className="flex flex-wrap gap-2">
            {sizes.map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setSize(n)}
                aria-pressed={n === size}
                className={cn(
                  "flex h-12 min-w-20 flex-col items-center justify-center rounded-md border px-3",
                  n === size ? "border-brand bg-brand/10" : "border-border hover:bg-foreground/5",
                )}
              >
                <span className="tabular text-[13px] font-semibold">{short(n)}</span>
                <span className="text-muted tabular text-[10.5px]">fee {feeText(preset, n)}</span>
              </button>
            ))}
          </div>

          <div className="border-border bg-surface mt-5 flex flex-wrap items-center gap-4 rounded-lg border p-4">
            <div className="min-w-0 flex-1 text-[12.5px]">
              <p className="font-semibold">
                {preset.firmName} {preset.name}, {money(size)}
              </p>
              <p className="text-muted mt-0.5">
                At {preset.firmName} this costs {fee} each try
                {preset.feeRefunded ? " (refunded with your first reward if you pass)" : ""}. Here:
                free, as often as you need. Next you&apos;ll read the rules, worked out for{" "}
                {money(size)}.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setStage("rules");
                setRead(false);
                setChecked(false);
                window.scrollTo(0, 0);
              }}
              className="bg-brand text-brand-foreground flex h-10 items-center gap-2 rounded-md px-4 text-[13px] font-semibold"
            >
              Read the rules <ArrowRight className="size-4" />
            </button>
          </div>
        </section>
      )}

      {stage === "rules" && (
        <section>
          <BackButton onClick={() => setStage("pick")} />
          <h2 className="mt-2 text-[16px] font-semibold">
            The rules of {preset.firmName} {preset.name}, for {money(size)}
          </h2>
          <p className="text-muted mt-1 text-[12.5px]">
            Read each one. They work here exactly as at the firm, down to the time the day resets.
          </p>
          <div className="mt-4">
            <RulesCards preset={preset} size={size} />
          </div>
          <div className="mt-5 flex justify-end">
            <button
              type="button"
              onClick={() => {
                setStage("check");
                window.scrollTo(0, 0);
              }}
              className="bg-foreground text-background flex h-10 items-center gap-2 rounded-md px-4 text-[13px] font-semibold"
            >
              I&apos;ve read them: short check <ArrowRight className="size-4" />
            </button>
          </div>
        </section>
      )}

      {stage === "check" && (
        <section className="max-w-3xl">
          <BackButton onClick={() => setStage("rules")} label="Back to the rules" />
          <h2 className="mt-2 text-[16px] font-semibold">Quick check before you start</h2>
          <p className="text-muted mt-1 text-[12.5px]">
            Most fails come from one misunderstood rule. Get these right and you&apos;re ready.
          </p>
          <div className="mt-4">
            <RulesCheck preset={preset} size={size} onPassed={setChecked} />
          </div>
          <label className="mt-4 flex items-start gap-2 text-[12.5px]">
            <input
              type="checkbox"
              checked={read}
              onChange={(e) => setRead(e.target.checked)}
              className="mt-0.5"
            />
            <span>
              I&apos;ve read the rules of {preset.firmName} {preset.name}. I know a broken loss
              limit ends the {preset.steps === 0 ? "account" : "challenge"} at once.
            </span>
          </label>
          <div className="mt-4 flex items-center justify-end gap-3">
            {!checked && (
              <span className="text-muted text-[12px]">
                Answer every question correctly to start.
              </span>
            )}
            <button
              type="button"
              disabled={!checked || !read}
              onClick={start}
              className="bg-brand text-brand-foreground flex h-10 items-center gap-2 rounded-md px-4 text-[13px] font-semibold disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Trophy className="size-4" />{" "}
              {preset.steps === 0 ? "Start the account" : "Start the challenge"}
            </button>
          </div>
        </section>
      )}

      <p className="text-muted border-border border-t pt-4 text-[11.5px] leading-relaxed">
        Rules as of {preset.checked}, copied from {preset.source}. Not affiliated with or endorsed
        by {preset.firmName}. Practice with simulated money; passing here is not a guarantee of
        passing at the firm. Always check the firm&apos;s official page before you pay.
      </p>
    </div>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <>
      <dt className="text-muted">{label}</dt>
      <dd className="tabular text-right font-medium">{value}</dd>
    </>
  );
}

function BackButton({ onClick, label = "Back" }: { onClick: () => void; label?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="text-muted hover:text-foreground flex items-center gap-1 text-[12px]"
    >
      <ArrowLeft className="size-3.5" /> {label}
    </button>
  );
}

function TryCard({ v }: { v: ChallengeView }) {
  const target = v.check.goals.find((g) => g.id === "target");
  const status =
    v.status === "failed" ? "failed" : v.status === "passed" ? "passed" : "in-progress";
  return (
    <div className="border-border bg-surface flex flex-col rounded-lg border p-4">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-[13px] font-semibold">
            {v.preset.name} · {short(v.state.startingBalance)}
          </p>
          <p className="text-muted text-[11.5px]">
            {v.preset.firmName} · {v.c.phase === 0 ? "Funded" : `Phase ${v.c.phase}`} · Try{" "}
            {v.c.tryNo}
          </p>
        </div>
        {v.status === "funded" ? (
          <span className="bg-brand text-brand-foreground rounded px-1.5 py-px text-[10px] font-semibold">
            Funded
          </span>
        ) : (
          <StatusTag status={status} />
        )}
      </div>
      <p className="tabular mt-3 text-[18px] font-semibold">
        {money(Math.round(v.state.balance * 100) / 100)}
      </p>
      {target && v.status === "active" && (
        <div className="mt-2">
          <div className="bg-surface-raised h-1 overflow-hidden rounded-full">
            <div
              className="bg-profit h-full rounded-full"
              style={{ width: `${Math.min(100, (target.used / target.limit) * 100)}%` }}
            />
          </div>
          <p className="text-muted mt-1 text-[11px]">
            {money(Math.round(target.used * 100) / 100)} of {money(target.limit)} target ·{" "}
            {v.preset.minDays ? `${v.check.days}/${v.preset.minDays} days` : `${v.check.days} days`}
          </p>
        </div>
      )}
      <div className="mt-auto flex gap-2 pt-3">
        <Link
          href={`/challenges/${v.info.id}`}
          className="border-border hover:bg-foreground/5 flex h-8 flex-1 items-center justify-center rounded-md border text-[12px] font-medium"
        >
          Status
        </Link>
        {(v.status === "active" || v.status === "funded") && (
          <Link
            href="/trade"
            onClick={() => switchAccount(v.info.id, { quiet: true })}
            className="bg-foreground text-background flex h-8 flex-1 items-center justify-center rounded-md text-[12px] font-medium"
          >
            Trade it
          </Link>
        )}
      </div>
    </div>
  );
}
