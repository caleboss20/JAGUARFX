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
import { ArrowLeft, ArrowRight, Check, ChevronRight, Trophy } from "lucide-react";
import { cn } from "@/lib/utils";
import { setChallengeSafety, startChallenge, switchAccount } from "@/features/trade/paper-engine";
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
import { FIRM_BG, FirmCards } from "./firm-cards";
import { ReadinessPanel } from "./readiness-panel";
import { RuleChanges } from "./rule-changes";
import { StatusTag } from "./challenge-strip";
import { readDraft, SafetyStopFields, suggestedDraft, type SafetyDraft } from "./safety-stop-card";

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
  /** Your own safety stop for this challenge: on, with Jaguar's suggestion, unless you switch it off. */
  const [useSafety, setUseSafety] = useState(true);
  const [safety, setSafety] = useState<SafetyDraft | null>(null);
  const [read, setRead] = useState(false);
  const router = useRouter();
  const preset = PRESETS.find((p) => p.id === presetId)!;
  const fee = feeText(preset, size);
  /** The challenges of this firm and kind, and every size any of them offers. */
  const group = PRESETS.filter((p) => p.firm === firm && p.steps === steps);
  const sizes = [...new Set(group.flatMap(sizesFor))].sort((a, b) => a - b);

  const choose = (p: ChallengePreset) => {
    setPresetId(p.id);
    if (!p.fees[size]) setSize(p.fees[10_000] ? 10_000 : sizesFor(p)[0]);
  };

  /** A size first: keep the challenge if it offers it, else the first one that does. */
  const pickSize = (n: number) => {
    setSize(n);
    if (!preset.fees[n]) {
      const other = group.find((p) => p.fees[n]);
      if (other) setPresetId(other.id);
    }
  };

  /** "€339" for one challenge, "from $46" when the size has several. */
  const sizeFee = (n: number) => {
    const offers = group.filter((p) => p.fees[n]);
    if (offers.length === 1) return feeText(offers[0], n);
    const cheapest = offers.reduce((a, b) => (b.fees[n] < a.fees[n] ? b : a));
    return `from ${feeText(cheapest, n)}`;
  };

  const pickFirm = (id: FirmId) => {
    const f = FIRMS.find((x) => x.id === id)!;
    const first = PRESETS.find((p) => p.id === f.first)!;
    setFirm(id);
    setSteps(first.steps);
    choose(first);
    document.getElementById("start-challenge")?.scrollIntoView({ behavior: "smooth" });
  };

  const safetyDraft = safety ?? suggestedDraft(preset);
  const safetyRead = useSafety ? readDraft(safetyDraft, preset) : null;
  const safetyProblem = safetyRead && "problem" in safetyRead ? safetyRead.problem : null;

  const start = () => {
    if (safetyProblem) return;
    const id = startChallenge(preset.id, size);
    if (!id) return;
    if (safetyRead && "stop" in safetyRead) setChallengeSafety(id, safetyRead.stop);
    router.push("/trade");
  };

  const failed = all.filter((v) => v.status === "failed");
  const spent = feesTotal(all);
  const lost = feesTotal(failed);

  return (
    <div className="mx-auto max-w-6xl space-y-12">
      <header className="pt-2">
        <div className="relative">
          <h1 className="max-w-3xl text-[34px] leading-[1.1] font-bold tracking-tight sm:text-[44px]">
            Pass the challenge on practice money first.
          </h1>
          <p className="text-muted mt-4 max-w-2xl text-[16.5px] leading-7">
            The exact targets, loss limits, leverage and fees of Equity Edge and FTMO. Try as often
            as you need: each fee is counted like at the firm, and nothing is charged to you.
          </p>
          <p className="mt-3 max-w-2xl text-[14.5px] leading-6">
            <span className="font-semibold">Practice only.</span> Jaguar is not a prop firm.
            Everything here is practice money: we don&apos;t give funding or pay out any profits. We
            help you practise a firm&apos;s challenge for free, before you buy the real one from the
            firm.
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() =>
                document.getElementById("start-challenge")?.scrollIntoView({ behavior: "smooth" })
              }
              className="bg-brand flex h-12 items-center gap-2 rounded-xl px-6 text-[15px] font-semibold text-white shadow-sm transition-transform hover:-translate-y-px"
            >
              Start a challenge <ArrowRight className="size-4" />
            </button>
            {all.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  document.getElementById("your-tries")?.scrollIntoView({ behavior: "smooth" })
                }
                className="border-border hover:bg-foreground/5 flex h-12 items-center rounded-xl border px-6 text-[15px] font-semibold"
              >
                Your tries ({all.length})
              </button>
            )}
          </div>

          <dl className="border-border mt-10 grid grid-cols-2 gap-y-6 border-t pt-7 lg:grid-cols-4">
            <Fact value="2 firms" text="Equity Edge and FTMO" />
            <Fact value={`${PRESETS.length} challenges`} text="2-Step, 1-Step and Instant" />
            <Fact value="Exact rules" text="from the firms' own pages" />
            <Fact
              value={spent || "No charge"}
              text={spent ? "fees counted, never paid" : "fees are counted, never paid"}
            />
          </dl>
        </div>
      </header>

      {stage === "pick" && <FirmCards onPick={pickFirm} />}

      {stage === "pick" && <ChallengesGuide />}

      {all.length > 0 && stage === "pick" && (
        <section id="your-tries" className="scroll-mt-6">
          <div className="flex items-baseline justify-between gap-3">
            <h2 className="text-[19px] font-semibold tracking-tight">Your challenges</h2>
            {spent && (
              <p className="text-muted text-[13.5px]">
                {lost ? (
                  <>
                    At the firm, your {failed.length} failed {failed.length === 1 ? "try" : "tries"}{" "}
                    would have cost you <b className="text-loss tabular">{lost}</b>. Here: $0.
                  </>
                ) : (
                  <>
                    At the firm, your {all.length} {all.length === 1 ? "try" : "tries"} would have
                    cost <b className="text-foreground tabular">{spent}</b>. Here: $0.
                  </>
                )}
              </p>
            )}
          </div>
          <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {all.map((v) => (
              <TryCard key={v.info.id} v={v} />
            ))}
          </div>
        </section>
      )}

      {stage === "pick" && <RuleChanges />}
      {stage === "pick" && <ReadinessPanel all={all} />}

      {stage === "pick" && (
        <section id="start-challenge" className="scroll-mt-6">
          <h2 className="text-[22px] font-semibold tracking-tight">Start a challenge</h2>
          <p className="text-muted mt-1.5 text-[14px] leading-6">
            Pick the firm, the kind of challenge and your account size. Prices are the firm&apos;s
            own.
          </p>
          <div className="border-border bg-surface mt-5 grid gap-6 rounded-2xl border p-5 sm:p-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <div>
              <StepLabel n={1} text="Firm" />
              <div className="grid grid-cols-2 gap-3" role="group" aria-label="Firm">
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
                      "relative flex h-14 items-center gap-3 overflow-hidden rounded-xl border px-4 text-left text-[15px] font-semibold transition-colors",
                      firm === f.id
                        ? "border-transparent text-white"
                        : "border-border hover:bg-foreground/5",
                      firm === f.id && FIRM_BG[f.id],
                    )}
                  >
                    <span
                      aria-hidden
                      className={cn(
                        "grid size-5 shrink-0 place-items-center rounded-full border-2",
                        firm === f.id ? "border-white" : "border-border",
                      )}
                    >
                      {firm === f.id && <span className="size-2 rounded-full bg-white" />}
                    </span>
                    {f.name}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <StepLabel n={2} text="Kind of challenge" />
              <div className="bg-surface-raised flex h-14 rounded-xl p-1">
                {([2, 1, 0] as const)
                  .filter((n) => PRESETS.some((p) => p.firm === firm && p.steps === n))
                  .map((n) => (
                    <button
                      key={n}
                      type="button"
                      aria-pressed={steps === n}
                      onClick={() => {
                        setSteps(n);
                        const first =
                          PRESETS.find(
                            (p) => p.firm === firm && p.steps === n && p.style === preset.style,
                          ) ?? PRESETS.find((p) => p.firm === firm && p.steps === n);
                        if (first) choose(first);
                      }}
                      className={cn(
                        "flex-1 rounded-lg text-[14.5px] font-semibold",
                        steps === n ? "bg-surface shadow-sm" : "text-muted hover:text-foreground",
                      )}
                    >
                      {n === 0 ? "Instant" : `${n}-Step`}
                    </button>
                  ))}
              </div>
            </div>

            <div className="xl:col-span-2">
              <StepLabel n={3} text="Account size" />
              <div className="grid grid-cols-[repeat(auto-fit,minmax(7.5rem,1fr))] gap-3">
                {sizes.map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => pickSize(n)}
                    aria-pressed={n === size}
                    className={cn(
                      "flex h-[4.5rem] flex-col items-center justify-center gap-0.5 rounded-xl border px-3",
                      n === size
                        ? "border-brand bg-brand/10"
                        : "border-border hover:bg-foreground/5",
                    )}
                  >
                    <span className="tabular text-[18px] font-semibold">{short(n)}</span>
                    <span className="text-muted tabular text-[12.5px]">fee {sizeFee(n)}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div
            className={cn(
              "mt-8 grid gap-5",
              group.length === 1 ? "lg:grid-cols-[minmax(0,27rem)_1fr]" : "lg:grid-cols-3",
            )}
          >
            {group.map((p) => (
              <PresetCard
                key={p.id}
                p={p}
                size={size}
                selected={p.id === presetId}
                onPick={() => choose(p)}
              />
            ))}
            {group.length === 1 && <InMoney p={preset} size={size} />}
          </div>

          <div className="border-border bg-surface mt-8 flex flex-wrap items-center gap-5 rounded-xl border p-6">
            <div className="min-w-0 flex-1">
              <p className="text-[17px] font-semibold tracking-tight">
                {preset.firmName} {preset.name}, {money(size)}
              </p>
              <p className="text-muted mt-1.5 text-[14px] leading-6">
                At {preset.firmName} this account costs <b className="text-foreground">{fee}</b>
                {preset.feeRefunded ? ", paid back with your first reward if you pass" : ""}. Here
                you pay nothing. We only write {fee} in your practice costs, so you see what each
                try would really cost you. Next: the rules for {money(size)}.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setStage("rules");
                setRead(false);
                setChecked(false);
                setSafety(null); // the suggestion follows the challenge you picked
                window.scrollTo(0, 0);
              }}
              className="bg-brand text-brand-foreground flex h-11 items-center gap-2 rounded-lg px-5 text-[14px] font-semibold"
            >
              Read the rules <ArrowRight className="size-4" />
            </button>
          </div>
        </section>
      )}

      {stage === "rules" && (
        <section>
          <BackButton onClick={() => setStage("pick")} />
          <h2 className="mt-3 text-[24px] leading-tight font-semibold tracking-tight">
            The rules of {preset.firmName} {preset.name}, for {money(size)}
          </h2>
          <p className="text-muted mt-2 text-[15px] leading-7">
            Read each one. They work here exactly as at the firm, down to the time the day resets.
          </p>
          <div className="mt-6">
            <RulesCards preset={preset} size={size} />
          </div>
          <div className="mt-8 flex justify-end">
            <button
              type="button"
              onClick={() => {
                setStage("check");
                window.scrollTo(0, 0);
              }}
              className="bg-foreground text-background flex h-11 items-center gap-2 rounded-lg px-5 text-[14px] font-semibold"
            >
              I&apos;ve read them: short check <ArrowRight className="size-4" />
            </button>
          </div>
        </section>
      )}

      {stage === "check" && (
        <section className="max-w-3xl">
          <BackButton onClick={() => setStage("rules")} label="Back to the rules" />
          <h2 className="mt-3 text-[24px] leading-tight font-semibold tracking-tight">
            Quick check before you start
          </h2>
          <p className="text-muted mt-2 text-[15px] leading-7">
            Most fails come from one misunderstood rule. Get these right and you&apos;re ready.
          </p>
          <div className="mt-6">
            <RulesCheck preset={preset} size={size} onPassed={setChecked} />
          </div>
          <div className="border-border bg-surface mt-8 rounded-xl border p-5">
            <h3 className="text-[16px] font-semibold tracking-tight">
              Your plan: a safety stop before the firm&apos;s
            </h3>
            <p className="text-muted mt-1.5 text-[13.5px] leading-6">
              Challenges are a rules game. Most traders fail by breaking a loss limit on one bad
              day, not because their strategy is bad. Turn the firm&apos;s rules into your own, a
              little tighter, and you stop before {preset.firmName} stops you. You can change it any
              time on the challenge page.
            </p>
            <label className="mt-4 flex items-center gap-2.5 text-[14px] font-medium">
              <input
                type="checkbox"
                checked={useSafety}
                onChange={(e) => setUseSafety(e.target.checked)}
              />
              Use my own safety stop
            </label>
            {useSafety && (
              <div className="mt-4">
                <SafetyStopFields
                  preset={preset}
                  size={size}
                  draft={safetyDraft}
                  onChange={setSafety}
                />
                {safetyProblem && (
                  <p role="alert" className="text-loss mt-3 text-[13px]">
                    {safetyProblem}
                  </p>
                )}
              </div>
            )}
          </div>
          <label className="mt-6 flex items-start gap-2.5 text-[14px] leading-6">
            <input
              type="checkbox"
              checked={read}
              onChange={(e) => setRead(e.target.checked)}
              className="mt-1.5"
            />
            <span>
              I&apos;ve read the rules of {preset.firmName} {preset.name}. I know a broken loss
              limit ends the {preset.steps === 0 ? "account" : "challenge"} at once.
            </span>
          </label>
          <div className="mt-6 flex items-center justify-end gap-4">
            {!checked && (
              <span className="text-muted text-[13.5px]">
                Answer every question correctly to start.
              </span>
            )}
            <button
              type="button"
              disabled={!checked || !read || !!safetyProblem}
              onClick={start}
              className="bg-brand text-brand-foreground flex h-11 items-center gap-2 rounded-lg px-5 text-[14px] font-semibold disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Trophy className="size-4" />{" "}
              {preset.steps === 0 ? "Start the account" : "Start the challenge"}
            </button>
          </div>
        </section>
      )}

      <p className="text-muted border-border border-t pt-6 text-[12.5px] leading-6">
        Rules as of {preset.checked}, copied from {preset.source}. Not affiliated with or endorsed
        by {preset.firmName}. Practice with simulated money; passing here is not a guarantee of
        passing at the firm. Always check the firm&apos;s official page before you pay.
      </p>
    </div>
  );
}

const BEST_FIRST = new Set(["ee-2-legacy", "ftmo-2"]);

function newsText(p: ChallengePreset): string {
  if (p.steps === 0 && p.newsMinutesFunded) return `${p.newsMinutesFunded} min each side`;
  if (p.newsMinutesEachSide) return `${p.newsMinutesEachSide} min each side`;
  if (p.newsMinutesFunded) return `Free, ${p.newsMinutesFunded} min once funded`;
  return "Free";
}

/** One challenge, laid out like a prop firm's pricing card. */
function PresetCard({
  p,
  size,
  selected,
  onPick,
}: {
  p: ChallengePreset;
  size: number;
  selected: boolean;
  onPick: () => void;
}) {
  const kind = p.steps === 0 ? "No challenge" : p.steps === 2 ? "Two phases" : "One phase";
  const offered = !!p.fees[size];
  return (
    <button
      type="button"
      onClick={onPick}
      disabled={!offered}
      aria-pressed={selected}
      className={cn(
        "bg-surface relative flex flex-col rounded-2xl border text-left transition-[border-color,box-shadow] disabled:cursor-not-allowed disabled:opacity-45",
        selected
          ? "border-brand ring-brand shadow-md ring-2"
          : "border-border hover:border-foreground/25 hover:shadow-sm",
      )}
    >
      {BEST_FIRST.has(p.id) && (
        <span className="bg-brand absolute -top-3 left-6 rounded-full px-3 py-1 text-[11.5px] font-semibold text-white">
          Best first challenge
        </span>
      )}
      <span
        className={cn(
          "absolute top-5 right-5 grid size-6 place-items-center rounded-full border",
          selected ? "border-white bg-white text-[#0b1220]" : "border-white/60",
        )}
        aria-hidden
      >
        {selected && <Check className="size-3.5" strokeWidth={3} />}
      </span>

      <div className={cn("rounded-t-2xl px-6 pt-7 pb-6 text-white", FIRM_BG[p.firm])}>
        <p className="text-[12.5px] font-medium tracking-wide text-white/80 uppercase">
          {p.firmName} · {kind}
        </p>
        <p className="mt-1 text-[22px] leading-tight font-semibold tracking-tight">{p.name}</p>
        <p className="mt-4 flex items-baseline gap-2">
          {offered ? (
            <>
              <span className="tabular text-[30px] leading-none font-semibold tracking-tight">
                {feeText(p, size)}
              </span>
              <span className="text-[13px] text-white/80">
                one-time, {short(size)} account{p.feeRefunded ? ", refunded" : ""}
              </span>
            </>
          ) : (
            <span className="text-[15px] leading-[30px] font-semibold">
              Not offered at {short(size)}
            </span>
          )}
        </p>
      </div>

      <Path p={p} />

      <div className="border-border mx-6 grid grid-cols-3 divide-x rounded-xl border">
        <Big label="Daily loss" value={`${p.dailyLossPct}%`} />
        <Big label="Max loss" value={`${p.maxLossPct}%`} note={p.maxLossType} />
        <Big label="Min. days" value={p.minDays ? String(p.minDays) : "None"} />
      </div>

      <dl className="mx-6 mt-4 text-[13.5px]">
        {p.consistencyPct && <Row label="Best day" value={`Max ${p.consistencyPct}% of profit`} />}
        <Row label="Leverage" value={leverageText(p)} />
        <Row label="Commission" value={commissionText(p)} />
        <Row label="News" value={newsText(p)} />
        <Row label="Fee back" value={p.feeRefunded ? "With your 1st reward" : "No"} />
        {p.rewardSplit && <Row label="Your share" value={p.rewardSplit} />}
      </dl>

      <p className="text-muted border-border mx-6 mt-auto border-t pt-4 pb-6 text-[13.5px] leading-6">
        {IN_SHORT[p.id]}
      </p>
    </button>
  );
}

/** Beside a lone card: the rules turned into money for the chosen size. */
function InMoney({ p, size }: { p: ChallengePreset; size: number }) {
  const pct = (x: number) => (size * x) / 100;
  const share = Number.parseInt(p.rewardSplit ?? "90", 10) || 90;
  const profit = pct(p.targets[0] ?? 10);
  const rows: { label: string; value: string; note: string; tone?: "profit" | "loss" }[] = [
    {
      label: "Fee",
      value: feeText(p, size),
      note: p.feeRefunded ? "back with your 1st reward" : "one-time",
    },
    ...p.targets.map((t, i) => ({
      label: p.steps === 2 ? `Phase ${i + 1} target` : "Target",
      value: `+${money(pct(t))}`,
      note: `reach ${money(size + pct(t))}`,
      tone: "profit" as const,
    })),
    {
      label: "Max daily loss",
      value: money(pct(p.dailyLossPct)),
      note: "a day, open trades count",
      tone: "loss",
    },
    {
      label: "Max loss",
      value: money(pct(p.maxLossPct)),
      note:
        p.maxLossType === "static"
          ? `line stays at ${money(size - pct(p.maxLossPct))}`
          : "line follows you up",
      tone: "loss",
    },
  ];
  return (
    <div className="border-border bg-surface flex flex-col rounded-2xl border p-6 sm:p-8">
      <p className="text-muted text-[12.5px] font-medium tracking-wide uppercase">In money</p>
      <h3 className="mt-1 text-[22px] leading-tight font-semibold tracking-tight">
        Your {money(size)} account
      </h3>
      <dl className="mt-6 grid gap-x-8 gap-y-6 sm:grid-cols-2">
        {rows.map((r) => (
          <div key={r.label}>
            <dt className="text-muted text-[13px]">{r.label}</dt>
            <dd
              className={cn(
                "tabular mt-1 text-[26px] leading-none font-semibold tracking-tight",
                r.tone === "profit" && "text-profit",
                r.tone === "loss" && "text-loss",
              )}
            >
              {r.value}
            </dd>
            <dd className="text-muted mt-1.5 text-[13px]">{r.note}</dd>
          </div>
        ))}
      </dl>
      <p className="border-border mt-auto border-t pt-5 text-[14px] leading-6">
        {p.steps === 0 ? "Funded from day one" : "Once funded"}, make {money(profit)} and you keep{" "}
        <b className="text-profit">{money((profit * share) / 100)}</b> ({share}%).
        {p.consistencyPct
          ? ` To withdraw, no single day may be more than ${p.consistencyPct}% of your profit.`
          : ""}
      </p>
    </div>
  );
}

/** Phase 1 > Phase 2 > Funded, with real arrows between the steps. */
function Path({ p }: { p: ChallengePreset }) {
  return (
    <div className="mx-6 my-6 flex items-center gap-1.5">
      {p.targets.map((t, i) => (
        <span key={i} className="contents">
          <span className="bg-surface-raised flex min-w-0 flex-1 flex-col items-center rounded-xl px-1.5 py-2.5">
            <span className="text-muted text-[11.5px] font-medium">
              {p.steps === 2 ? `Phase ${i + 1}` : "Target"}
            </span>
            <span className="tabular text-[18px] font-semibold">+{t}%</span>
          </span>
          <ChevronRight className="text-muted size-4 shrink-0" aria-hidden />
        </span>
      ))}
      <span className="bg-brand/12 text-brand-ink flex min-w-0 flex-1 flex-col items-center rounded-xl px-1.5 py-2.5">
        <span className="flex items-center gap-1 text-[11.5px] font-medium whitespace-nowrap">
          <Trophy className="size-3.5 shrink-0" aria-hidden />
          {p.steps === 0 ? "Day one" : "Then"}
        </span>
        <span className="text-[18px] font-semibold whitespace-nowrap">Funded</span>
      </span>
    </div>
  );
}

function Big({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="border-border flex min-w-0 flex-col items-center px-2 py-3 text-center">
      <span className="tabular text-[20px] leading-tight font-semibold">{value}</span>
      <span className="text-muted mt-0.5 text-[12px] whitespace-nowrap">{label}</span>
      {note && (
        <span className="text-muted/80 text-[11px] leading-tight whitespace-nowrap">{note}</span>
      )}
    </div>
  );
}

/** One fact in the row under the headline. */
function Fact({ value, text }: { value: string; text: string }) {
  return (
    <div className="border-border pr-4 lg:border-l lg:pl-6 lg:first:border-l-0 lg:first:pl-0">
      <dt className="tabular text-[22px] leading-tight font-semibold tracking-tight">{value}</dt>
      <dd className="text-muted mt-1 text-[13.5px]">{text}</dd>
    </div>
  );
}

/** "1  Firm": a numbered step over each part of the picker. */
function StepLabel({ n, text }: { n: number; text: string }) {
  return (
    <p className="mb-3 flex items-center gap-2.5 text-[15px] font-semibold">
      <span className="bg-foreground text-background tabular grid size-6 place-items-center rounded-full text-[12.5px]">
        {n}
      </span>
      {text}
    </p>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="border-border flex items-start justify-between gap-4 border-t py-2.5">
      <dt className="text-muted shrink-0">{label}</dt>
      <dd className="tabular text-right font-medium">{value}</dd>
    </div>
  );
}

function BackButton({ onClick, label = "Back" }: { onClick: () => void; label?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="text-muted hover:text-foreground flex items-center gap-1.5 text-[13.5px]"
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
    <div className="border-border bg-surface flex flex-col rounded-xl border p-5">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-[15px] font-semibold">
            {v.preset.name} · {short(v.state.startingBalance)}
          </p>
          <p className="text-muted mt-0.5 text-[13px]">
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
      <p className="tabular mt-4 text-[24px] font-semibold tracking-tight">
        {money(Math.round(v.state.balance * 100) / 100)}
      </p>
      {target && v.status === "active" && (
        <div className="mt-3">
          <div className="bg-surface-raised h-1.5 overflow-hidden rounded-full">
            <div
              className="bg-profit h-full rounded-full"
              style={{ width: `${Math.min(100, (target.used / target.limit) * 100)}%` }}
            />
          </div>
          <p className="text-muted mt-2 text-[12.5px]">
            {money(Math.round(target.used * 100) / 100)} of {money(target.limit)} target ·{" "}
            {v.preset.minDays ? `${v.check.days}/${v.preset.minDays} days` : `${v.check.days} days`}
          </p>
        </div>
      )}
      <div className="mt-auto flex gap-2 pt-5">
        <Link
          href={`/challenges/${v.info.id}`}
          className="border-border hover:bg-foreground/5 flex h-10 flex-1 items-center justify-center rounded-lg border text-[13.5px] font-medium"
        >
          Status
        </Link>
        {(v.status === "active" || v.status === "funded") && (
          <Link
            href="/trade"
            onClick={() => switchAccount(v.info.id, { quiet: true })}
            className="bg-foreground text-background flex h-10 flex-1 items-center justify-center rounded-lg text-[13.5px] font-medium"
          >
            Trade it
          </Link>
        )}
      </div>
    </div>
  );
}
