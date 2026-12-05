"use client";
/**
 * The Guide (/guide): Jaguar explained for a complete beginner.
 *
 *   The 3 levels     Cub, Wild, Apex: what each is, who it's for, the money,
 *                    and the questions people ask.
 *   How you climb    the path from Cub to Apex in 3 plain steps.
 *   Apex rules       each rule in one sentence, a small example with real
 *                    numbers, and why it exists.
 *   Words            every trading word Jaguar uses, in plain English.
 *   I'm confused     the questions beginners actually ask.
 *
 * Other screens link straight to a part: /guide#apex, /guide#confused, ...
 * The words live in guide-content.ts.
 */
import { ChevronDown, Dumbbell, Landmark } from "lucide-react";
import Image from "next/image";
import { APEX_RULES_SIMPLE, CONFUSED, LEVELS, WORDS } from "./guide-content";

const ART = { cub: "levelCub", wild: "levelWild", apex: "levelApex" } as const;

const JUMP = [
  { href: "#levels", label: "The 3 levels" },
  { href: "#climb", label: "How you climb" },
  { href: "#apex-rules", label: "Apex rules" },
  { href: "#words", label: "Trading words" },
  { href: "#confused", label: "I'm confused" },
] as const;

export function GuidePage() {
  return (
    <div className="mx-auto max-w-4xl">
      <h1 className="text-[22px] font-semibold tracking-tight">Guide</h1>
      <p className="text-muted mt-1 max-w-2xl text-[14px] leading-relaxed">
        Jaguar explained simply. No experience needed. If a word or a rule ever confuses you, the
        answer is on this page.
      </p>
      <nav aria-label="On this page" className="mt-4 flex flex-wrap gap-2">
        {JUMP.map((j) => (
          <a
            key={j.href}
            href={j.href}
            className="border-border hover:bg-foreground/5 rounded-full border px-3 py-1.5 text-[12.5px] font-medium"
          >
            {j.label}
          </a>
        ))}
      </nav>

      {/* ---- The 3 levels ---- */}
      <Section
        id="levels"
        title="The 3 levels"
        intro="Like a jaguar growing up. You start small and safe, and the money feels more real as you prove yourself."
      >
        <div className="grid gap-3 md:grid-cols-3">
          {LEVELS.map((l, i) => (
            <article
              key={l.id}
              id={l.id}
              className="border-border bg-surface flex scroll-mt-6 flex-col rounded-xl border p-4"
            >
              <div className="flex items-center gap-3">
                <Image
                  src={`/home/3d/${ART[l.id]}.webp`}
                  alt=""
                  width={48}
                  height={48}
                  className="size-12 object-contain"
                />
                <div>
                  <p className="text-brand-ink text-[11px] font-semibold tracking-wider uppercase">
                    Level {i + 1}
                  </p>
                  <h3 className="text-[18px] font-semibold">{l.name}</h3>
                </div>
              </div>
              <p className="mt-3 text-[14px] leading-relaxed font-medium">{l.oneLine}</p>
              <dl className="mt-3 space-y-2 text-[13px] leading-relaxed">
                <div>
                  <dt className="text-muted text-[12px]">It&apos;s for you if</dt>
                  <dd>{l.forWho}</dd>
                </div>
                <div>
                  <dt className="text-muted text-[12px]">The money</dt>
                  <dd>{l.money}</dd>
                </div>
              </dl>
              <div className="border-border mt-3 space-y-1 border-t pt-3">
                {l.facts.map((f) => (
                  <Ask key={f.q} q={f.q} a={f.a} small />
                ))}
              </div>
            </article>
          ))}
        </div>
      </Section>

      {/* ---- How you climb ---- */}
      <Section
        id="climb"
        title="How you climb"
        intro="You never have to climb. Cub is always there. But if you want to, this is the path."
      >
        <ol className="grid gap-3 md:grid-cols-3">
          {[
            {
              title: "Practise in Cub",
              text: "Learn to place trades with a stop loss. Start again whenever you want. When you feel ready, open a Wild account in Settings, Your level.",
            },
            {
              title: "Survive in Wild",
              text: "Stay above your line (10% under your start) for 30 days in a row, trade on at least 10 different days, and end at least 5% up. Fall below the line and the count starts again once you're back above it.",
            },
            {
              title: "Graduate to Apex",
              text: "Answer 4 quick questions about the rules. Your Wild money moves into Apex, and the strictest rules begin. This is your rehearsal for a real account.",
            },
          ].map((s, i) => (
            <li key={s.title} className="border-border bg-surface rounded-xl border p-4">
              <span className="bg-brand grid size-7 place-items-center rounded-full text-[13px] font-semibold text-white">
                {i + 1}
              </span>
              <h3 className="mt-2.5 text-[15px] font-semibold">{s.title}</h3>
              <p className="text-muted mt-1 text-[13px] leading-relaxed">{s.text}</p>
            </li>
          ))}
        </ol>
      </Section>

      {/* ---- Apex rules ---- */}
      <Section
        id="apex-rules"
        title="The Apex rules, one by one"
        intro="Some rules are how real brokers work, so nothing surprises you later. Others are Jaguar's training rules: a real broker won't force them on you, so Apex builds the habit while the money is still pretend. Each one says which it is."
      >
        <div className="grid gap-3 md:grid-cols-2">
          {APEX_RULES_SIMPLE.map((r) => (
            <article key={r.title} className="border-border bg-surface rounded-xl border p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-[15px] font-semibold">{r.title}</h3>
                <span className="border-border text-muted inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11.5px] font-medium">
                  {r.kind === "broker" ? (
                    <Landmark className="text-foreground size-3.5" aria-hidden />
                  ) : (
                    <Dumbbell className="text-foreground size-3.5" aria-hidden />
                  )}
                  {r.kind === "broker" ? "Real brokers do this" : "Jaguar training rule"}
                </span>
              </div>
              <p className="mt-1 text-[13.5px] leading-relaxed">{r.simple}</p>
              <p className="bg-foreground/[0.04] mt-3 rounded-lg px-3 py-2 text-[13px] leading-relaxed">
                <span className="font-semibold">Example: </span>
                {r.example}
              </p>
              <p className="text-muted mt-2.5 text-[12.5px] leading-relaxed">
                <span className="text-foreground font-semibold">Why: </span>
                {r.why}
              </p>
            </article>
          ))}
        </div>
      </Section>

      {/* ---- Words ---- */}
      <Section
        id="words"
        title="Trading words, in plain English"
        intro="You'll see these words around Jaguar. Here's what each one means."
      >
        <dl className="border-border bg-surface divide-border grid divide-y rounded-xl border md:grid-cols-2 md:divide-y-0">
          {WORDS.map((w) => (
            <div key={w.word} className="border-border px-4 py-3 md:border-b md:odd:border-r">
              <dt className="text-[14px] font-semibold">{w.word}</dt>
              <dd className="text-muted mt-0.5 text-[13px] leading-relaxed">{w.simple}</dd>
            </div>
          ))}
        </dl>
      </Section>

      {/* ---- I'm confused ---- */}
      <Section
        id="confused"
        title="I'm confused about..."
        intro="The questions beginners ask most. Click one to see the answer."
      >
        <div className="border-border bg-surface divide-border divide-y rounded-xl border">
          {CONFUSED.map((c) => (
            <div key={c.q} className="px-4 py-1">
              <Ask q={c.q} a={c.a} />
            </div>
          ))}
        </div>
      </Section>
    </div>
  );
}

function Section({
  id,
  title,
  intro,
  children,
}: {
  id: string;
  title: string;
  intro: string;
  children: React.ReactNode;
}) {
  return (
    <section id={id} className="mt-10 scroll-mt-6">
      <h2 className="text-[18px] font-semibold tracking-tight">{title}</h2>
      <p className="text-muted mt-1 mb-4 max-w-2xl text-[13.5px] leading-relaxed">{intro}</p>
      {children}
    </section>
  );
}

/** A question that opens to its answer (no JavaScript needed). */
function Ask({ q, a, small = false }: { q: string; a: string; small?: boolean }) {
  return (
    <details className="group">
      <summary
        className={
          "flex cursor-pointer list-none items-start justify-between gap-3 py-2 font-medium " +
          (small ? "text-[13px]" : "text-[14px]")
        }
      >
        {q}
        <ChevronDown className="text-muted mt-0.5 size-4 shrink-0 transition-transform group-open:rotate-180" />
      </summary>
      <p
        className={"text-muted pb-2 leading-relaxed " + (small ? "text-[12.5px]" : "text-[13.5px]")}
      >
        {a}
      </p>
    </details>
  );
}
