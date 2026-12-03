/**
 * "Features" section: the tools that keep a trader disciplined.
 *
 * A bento grid of five cards. Each card pairs one sentence of copy with a
 * small, static product visual (pure markup + SVG, no JavaScript), so the
 * section is fully prerendered and costs nothing on the client.
 *
 *   Guardrails (wide) · Tilt Meter · Auto Journal · What If Replay · Prop Challenge
 *
 * Layout: 1 column on phones, 2 on tablets (Guardrails spans both),
 * 6-column bento on desktop (Guardrails 4 + Tilt 2, then 2 + 2 + 2).
 * Cards fade up with the scroll (`.reveal` in globals.css).
 *
 * The numbers inside the visuals are illustrative UI, not user statistics.
 */
import { Gauge, NotebookPen, Rewind, ShieldCheck, Trophy, type LucideIcon } from "lucide-react";
import { Container } from "@/components/layout/container";
import { cn } from "@/lib/utils";

export function FeaturesSection() {
  return (
    <section id="features" className="scroll-mt-20 py-24 md:py-32">
      <Container>
        <div className="max-w-2xl">
          <p className="text-brand-ink text-sm font-semibold tracking-[0.2em] uppercase">
            Features
          </p>
          <h2 className="font-display mt-4 text-4xl leading-[1.05] font-semibold tracking-[-0.03em] md:text-6xl">
            Built to stop your worst habits
          </h2>
          <p className="text-muted mt-5 max-w-xl text-base leading-relaxed md:text-lg">
            Most tools show you your mistakes after they cost you. Jaguar steps in before.
          </p>
        </div>

        <ul className="mt-14 grid gap-4 md:grid-cols-2 lg:grid-cols-6 lg:gap-5">
          <FeatureCard
            className="md:col-span-2 lg:col-span-4"
            icon={ShieldCheck}
            title="Guardrails"
            text="Set a daily loss limit, a max number of trades and your trading hours. Jaguar enforces them, even when you don't want it to."
          >
            <GuardrailsVisual />
          </FeatureCard>
          <FeatureCard
            className="lg:col-span-2"
            icon={Gauge}
            title="Tilt Meter"
            text="Spots emotional trading from how you behave: faster entries, bigger size, trades right after a loss."
          >
            <TiltVisual />
          </FeatureCard>
          <FeatureCard
            className="lg:col-span-2"
            icon={NotebookPen}
            title="Auto Journal"
            text="Every trade is logged for you. Add a note and a mood, and your stats build themselves."
          >
            <JournalVisual />
          </FeatureCard>
          <FeatureCard
            className="lg:col-span-2"
            icon={Rewind}
            title="What If Replay"
            text="Replays your month as if you had followed every rule, so you see what discipline is worth."
          >
            <ReplayVisual />
          </FeatureCard>
          <FeatureCard
            className="md:col-span-2 lg:col-span-2"
            icon={Trophy}
            title="Prop Challenge"
            text="Practise a prop firm's exact rules on paper before you pay for the real challenge."
          >
            <PropVisual />
          </FeatureCard>
        </ul>
      </Container>
    </section>
  );
}

function FeatureCard({
  icon: Icon,
  title,
  text,
  className,
  children,
}: {
  icon: LucideIcon;
  title: string;
  text: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <li
      className={cn(
        "reveal border-border bg-surface flex flex-col overflow-hidden rounded-2xl border p-6 md:p-7",
        className,
      )}
    >
      <div className="flex items-center gap-3">
        <span className="bg-surface-raised border-border text-foreground grid size-9 place-items-center rounded-lg border">
          <Icon className="size-4" />
        </span>
        <h3 className="font-display text-xl font-semibold tracking-tight">{title}</h3>
      </div>
      <p className="text-muted mt-4 leading-relaxed">{text}</p>
      <div className="mt-8 flex flex-1 items-end">{children}</div>
    </li>
  );
}

/* ------------------------------------------------------------------ */
/* Visuals: small static mockups of the product                       */
/* ------------------------------------------------------------------ */

const panel = "border-border bg-background w-full rounded-xl border";

/** The moment a guardrail fires: three rules, one breached, the order refused. */
function GuardrailsVisual() {
  const rules = [
    { label: "Daily loss limit", used: "$200 / $200", pct: 100, hit: true },
    { label: "Trades today", used: "4 / 5", pct: 80, hit: false },
    { label: "Session hours", used: "08:00 – 12:00", pct: 55, hit: false },
  ];
  return (
    <div className={cn(panel, "grid gap-5 p-4 sm:grid-cols-[1fr_auto] sm:items-center sm:p-5")}>
      <ul className="space-y-4">
        {rules.map((r) => (
          <li key={r.label}>
            <div className="flex items-baseline justify-between gap-4 text-sm">
              <span className={r.hit ? "text-foreground" : "text-muted"}>{r.label}</span>
              <span className={cn("tabular", r.hit ? "text-loss" : "text-muted")}>{r.used}</span>
            </div>
            <div className="bg-surface-raised mt-2 h-1.5 overflow-hidden rounded-full">
              <div
                className={cn("h-full rounded-full", r.hit ? "bg-loss" : "bg-foreground/40")}
                style={{ width: `${r.pct}%` }}
              />
            </div>
          </li>
        ))}
      </ul>
      <div className="border-loss/30 bg-loss/10 rounded-lg border px-4 py-3 sm:w-56">
        <p className="text-loss text-xs font-semibold tracking-[0.15em] uppercase">Order blocked</p>
        <p className="text-foreground mt-1 text-sm leading-snug">
          Daily loss limit reached. Trading resumes tomorrow.
        </p>
      </div>
    </div>
  );
}

/** A half-circle gauge pointing into the amber "warming up" zone. */
function TiltVisual() {
  // Gauge arc: centre (60,60), radius 48, from 180° (left) to 0° (right).
  const needleDeg = 128; // 0 = right, 180 = left
  const rad = (needleDeg * Math.PI) / 180;
  const nx = 60 + 38 * Math.cos(rad);
  const ny = 60 - 38 * Math.sin(rad);
  return (
    <div className={cn(panel, "flex items-center gap-5 p-4")}>
      <svg viewBox="0 0 120 68" className="w-32 shrink-0" aria-hidden>
        <path
          d="M12 60 A48 48 0 0 1 108 60"
          fill="none"
          stroke="currentColor"
          strokeWidth="8"
          strokeLinecap="round"
          className="text-surface-raised"
        />
        <path
          d="M12 60 A48 48 0 0 1 60 12"
          fill="none"
          stroke="var(--color-brand)"
          strokeWidth="8"
          strokeLinecap="round"
        />
        <line
          x1="60"
          y1="60"
          x2={nx}
          y2={ny}
          stroke="var(--color-foreground)"
          strokeWidth="3"
          strokeLinecap="round"
        />
        <circle cx="60" cy="60" r="5" fill="var(--color-foreground)" />
      </svg>
      <div>
        <p className="text-brand-ink text-sm font-semibold">Warming up</p>
        <p className="text-muted mt-1 text-sm leading-snug">3 trades in 6 minutes after a loss</p>
      </div>
    </div>
  );
}

/** One auto-logged journal entry. */
function JournalVisual() {
  return (
    <div className={cn(panel, "p-4")}>
      <div className="flex items-center justify-between text-sm">
        <span className="font-semibold">BTC/USDT · Long</span>
        <span className="text-profit tabular font-semibold">+$84.20</span>
      </div>
      <p className="text-muted tabular mt-1 text-xs">Entry 67,412.5 to exit 67,980.0 · 42 min</p>
      <div className="mt-3 flex flex-wrap gap-2 text-xs">
        <span className="bg-surface-raised rounded-full px-2.5 py-1">Followed plan</span>
        <span className="bg-surface-raised rounded-full px-2.5 py-1">Calm</span>
      </div>
      <p className="text-muted border-border mt-3 border-t pt-3 text-sm leading-snug italic">
        “Waited for the retest. Didn&apos;t chase.”
      </p>
    </div>
  );
}

/** Two equity curves: what happened vs. what would have happened with the rules followed. */
function ReplayVisual() {
  const actual = "M0 40 L20 34 L40 44 L60 30 L80 52 L100 46 L120 62 L140 56 L160 66";
  const rules = "M0 40 L20 34 L40 38 L60 26 L80 30 L100 20 L120 24 L140 14 L160 10";
  return (
    <div className={cn(panel, "p-4")}>
      <svg viewBox="0 0 160 76" className="h-24 w-full" preserveAspectRatio="none" aria-hidden>
        <path
          d={actual}
          fill="none"
          stroke="var(--color-muted)"
          strokeWidth="2"
          strokeDasharray="4 4"
          vectorEffect="non-scaling-stroke"
        />
        <path
          d={rules}
          fill="none"
          stroke="var(--color-brand)"
          strokeWidth="2"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs">
        <span className="text-muted flex items-center gap-1.5">
          <span className="border-muted w-4 border-t-2 border-dashed" /> What you did
        </span>
        <span className="flex items-center gap-1.5">
          <span className="bg-brand h-0.5 w-4" /> With your rules
        </span>
      </div>
    </div>
  );
}

/** Progress toward a typical two-step prop firm target. */
function PropVisual() {
  const rows = [
    { label: "Profit target", value: "6.2% / 10%", pct: 62 },
    { label: "Max daily loss", value: "1.1% / 5%", pct: 22 },
    { label: "Trading days", value: "7 / 10", pct: 70 },
  ];
  return (
    <ul className={cn(panel, "space-y-3 p-4")}>
      {rows.map((r) => (
        <li key={r.label}>
          <div className="flex justify-between gap-4 text-sm">
            <span className="text-muted">{r.label}</span>
            <span className="tabular">{r.value}</span>
          </div>
          <div className="bg-surface-raised mt-1.5 h-1.5 overflow-hidden rounded-full">
            <div className="bg-foreground/60 h-full rounded-full" style={{ width: `${r.pct}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}
