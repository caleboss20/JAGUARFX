"use client";
/**
 * "New to prop-firm challenges?": the basics, in plain words, before the
 * picker. What a prop firm is, what a challenge is, 1-Step vs 2-Step, what
 * Legacy / Swift / Flagship change, which to start with, what to expect.
 * Open until you close it (remembered in this browser).
 */
import { useLocalPref } from "@/features/trade/use-local-pref";
import { ChevronDown, GraduationCap } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  ChallengeJourney,
  ChallengeStoryChart,
  RewardPicture,
  StaticVsTrailing,
} from "./challenge-pictures";
import { PRESETS } from "../rules";

/** One line per challenge, shown on its card in the picker. */
export const IN_SHORT: Record<string, string> = {
  "ee-2-legacy":
    "The most room to make mistakes: 5% a day, 10% in total, and a line that never moves. Best first challenge.",
  "ee-2-swift": "Cheaper and a smaller first target (8%), but less room: 4% a day, 8% in total.",
  "ee-2-flagship":
    "The most expensive. Trade through news, leverage up to 1:100, 10% total room. Needs 3 trading days.",
  "ee-1-legacy":
    "One test only (10%), so it can be quicker. But the loss line follows your best point up.",
  "ee-1-swift":
    "The cheapest. One 8% test, with the tightest limits of all: 3% a day, 5% trailing.",
  "ee-1-flagship":
    "One 10% test, trade through news, leverage up to 1:50. Loss line follows you up.",
  "ftmo-2":
    "The classic: 10% then 5%, 5% a day, 10% in total on a line that never moves. 4 trading days a phase. Fee refunded with your first reward.",
  "ftmo-1":
    "One 10% test, but only 3% a day, and the 10% line follows your end-of-day balance up. Your best day can be at most half your profit.",
  "ftmo-instant":
    "No test: funded from the first trade, keep 90%. Costs more, 3% a day, and the 10% line follows each new closed balance high. To withdraw, no day may be over 30% of your profit.",
};

export function ChallengesGuide() {
  const [open, setOpen] = useLocalPref<boolean>("jaguar-challenges-guide-open", true);
  return (
    <section className="border-border bg-surface rounded-2xl border">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className="flex w-full items-center gap-4 px-6 py-5 text-left"
      >
        <span className="bg-brand/12 text-brand-ink grid size-11 shrink-0 place-items-center rounded-xl">
          <GraduationCap className="size-5" />
        </span>
        <span className="flex-1">
          <span className="block text-[18px] font-semibold tracking-tight">
            New to prop-firm challenges?
          </span>
          <span className="text-muted mt-1 block text-[14px] leading-6">
            What they are, what 1-Step, 2-Step, Legacy, Swift and Flagship mean, how FTMO differs,
            and which one to start with.
          </span>
        </span>
        <ChevronDown
          className={cn("text-muted size-5 transition-transform", open && "rotate-180")}
        />
      </button>
      {open && (
        <div className="border-border space-y-10 border-t px-6 py-8 text-[15.5px] leading-[1.75] sm:px-10">
          <ChallengeJourney />

          <Part n={1} title="What is a prop firm?">
            <p>
              A prop firm (short for &quot;proprietary trading firm&quot;) gives traders an account
              to trade with the firm&apos;s money instead of their own. If you make profit, you keep
              most of it. Equity Edge and the FTMO 1-Step advertise a 90% split: on $1,000 profit
              you&apos;d get $900. The FTMO 2-Step starts at 80% and can grow to 90%.
            </p>
            <p>
              They don&apos;t give that account to just anyone. First you pay a fee and pass a test
              to show you can make money <b>without losing too much</b>. That test is the{" "}
              <b>challenge</b>.
            </p>
            <RewardPicture />
          </Part>

          <Part n={2} title="What is a challenge?">
            <p>
              You get a practice account, for example $10,000. To pass you must reach a{" "}
              <b>profit target</b> (say +10%, so $11,000) while never breaking two loss limits:
            </p>
            <ul className="marker:text-muted ml-5 list-disc space-y-2.5">
              <li>
                <b>Max daily loss</b>: how much you may lose in one day (say 5% = $500).
              </li>
              <li>
                <b>Max loss</b>: how much you may lose in total (say 10% = $1,000).
              </li>
            </ul>
            <p>
              Break either one, even for a second with a trade still open, and the challenge is
              over. The fee is gone. You can buy a new try. There&apos;s no time limit, and you need
              a minimum number of trading days.
            </p>
            <p className="text-muted">
              So a challenge isn&apos;t really about making money fast. It tests whether you{" "}
              <b>control your losses</b>. Most people fail on a loss limit, not by missing the
              target.
            </p>
            <ChallengeStoryChart />
          </Part>

          <Part n={3} title="1-Step or 2-Step: how many tests">
            <div className="grid gap-4 md:grid-cols-2">
              <Box title="2-Step: two tests, more room">
                <p>
                  <b>Phase 1:</b> reach +10% (or 8%). Pass, and you get a fresh account for{" "}
                  <b>Phase 2:</b> reach +5%. Pass both, and you&apos;re funded.
                </p>
                <p>
                  The loss limits are wider (Legacy: 5% a day, 10% in total), and the max-loss line
                  is <b>static</b>: it stays at the same price for the whole challenge. Slower, but
                  more forgiving.
                </p>
              </Box>
              <Box title="1-Step: one test, less room">
                <p>One target (+10% or 8%), and you&apos;re funded. Quicker on paper.</p>
                <p>
                  But the limits are tighter (Legacy: 4% a day, 6% in total), and the max-loss line
                  is <b>trailing</b>: it moves up as your account grows. On $10,000 the line starts
                  at $9,400. Grow to $10,500 and it moves up to $9,900, so falling back to $9,900
                  fails the challenge, even though that&apos;s only $100 below where you started.
                </p>
              </Box>
            </div>
            <StaticVsTrailing />
          </Part>

          <Part n={4} title="Legacy, Swift or Flagship: the trade-off" wide>
            <p className="text-muted">
              Same idea in each: you pay more for more room or more freedom, or less for less.
            </p>
            <div className="border-border overflow-x-auto rounded-xl border">
              <table className="w-full text-[15.5px] leading-7">
                <thead className="bg-surface-raised text-muted text-left">
                  <tr>
                    <th className="text-foreground px-5 py-4 text-[16px] font-semibold"></th>
                    <th className="text-foreground px-5 py-4 text-[16px] font-semibold">Swift</th>
                    <th className="text-foreground px-5 py-4 text-[16px] font-semibold">Legacy</th>
                    <th className="text-foreground px-5 py-4 text-[16px] font-semibold">
                      Flagship
                    </th>
                  </tr>
                </thead>
                <tbody>
                  <Tr label="Price ($10K, 2-Step)" cells={fees2(10_000)} />
                  <Tr label="Target" cells={["8%, then 5%", "10%, then 5%", "8%, then 5%"]} />
                  <Tr
                    label="Room (2-Step)"
                    cells={["4% a day, 8% total", "5% a day, 10% total", "4% a day, 10% total"]}
                  />
                  <Tr
                    label="News"
                    cells={[
                      "No trades 2 min around big news",
                      "No trades 2 min around big news",
                      "Trade through news",
                    ]}
                  />
                  <Tr label="Leverage (2-Step)" cells={["1:30", "1:40", "1:100"]} />
                  <Tr
                    label="In short"
                    cells={[
                      "Cheapest, least room",
                      "The middle: most room per dollar",
                      "Most freedom, most expensive",
                    ]}
                  />
                </tbody>
              </table>
            </div>
          </Part>

          <Part n={5} title="Which one to start with?">
            <p>
              <b>2-Step Legacy.</b> It has the most room for mistakes (5% a day, 10% in total). Its
              loss line never moves, which is the easiest to understand. The slightly higher first
              target (10%) is a fair price for that room.
            </p>
            <p>
              Practise it here until you&apos;ve <b>passed it at least twice</b> in a row, then
              think about paying for the real one. Already bought a challenge? Practise that exact
              one here first.
            </p>
          </Part>

          <Part n={6} title="FTMO: the same idea, a few different details">
            <p>
              FTMO is the oldest well-known firm (since 2015). It has a 2-Step and a 1-Step
              challenge (sizes $10K to $200K), and an Instant account with no challenge ($5K to
              $100K). Prices are in euros.
            </p>
            <ul className="marker:text-muted ml-5 list-disc space-y-2.5">
              <li>
                <b>The day resets at midnight Prague time</b> (Equity Edge: 22:00 London). The daily
                limit starts from your <b>balance</b> at midnight; open profit then doesn&apos;t
                raise it.
              </li>
              <li>
                <b>2-Step:</b> 10% then 5%, 5% a day, 10% in total on a line that never moves, at
                least 4 trading days a phase. Pass, and the fee comes back with your first reward.
              </li>
              <li>
                <b>1-Step:</b> one 10% test and no minimum days, but only 3% a day. The 10% line
                follows your best end-of-day balance up. And your best day may be at most half your
                total profit (Consistency), so one lucky day isn&apos;t enough.
              </li>
              <li>
                <b>Instant:</b> no test at all. You pay more and the account is funded from your
                first trade. 3% a day; the 10% line steps up each time a trade closes at a new best
                balance (open profit doesn&apos;t move it). To withdraw a reward, your best day may
                be at most 30% of your total profit.
              </li>
              <li>
                <b>Costs:</b> $5 a lot on forex, a small % on gold and crypto. Leverage 1:100 on
                forex, 1:50 gold, only 1:3.33 on crypto.
              </li>
              <li>
                <b>News:</b> free during the challenge; once funded, no trades 2 minutes either side
                of big news.
              </li>
            </ul>
            <p className="text-muted">
              Which first? FTMO 2-Step: more room per day, a line that never moves, and the fee back
              if you make it.
            </p>
          </Part>

          <Part n={7} title="What to expect, start to finish">
            <ol className="marker:text-muted ml-5 list-decimal space-y-2.5">
              <li>Pick the challenge and size, read the rules, answer the check.</li>
              <li>
                Trade it like the real one: same targets, limits, day reset, leverage, news rule and
                commission as the firm.
              </li>
              <li>
                Break a limit: the trades close and the try ends, just like at the firm. Your trades
                are in your journal, so you can see exactly what went wrong.
              </li>
              <li>
                Reach the target with enough trading days: on 2-Step, Phase 2 opens; after the last
                phase, the funded account opens. It has the same loss limits and no target.
              </li>
            </ol>
            <p className="text-muted">
              The most common ways to fail: one trade risking too much of the daily limit, a losing
              trade left open past the limit, and on 1-Step, giving back profit after a good run.
            </p>
          </Part>
        </div>
      )}
    </section>
  );
}

function fees2(size: number): string[] {
  return ["ee-2-swift", "ee-2-legacy", "ee-2-flagship"].map(
    (id) => `$${PRESETS.find((p) => p.id === id)?.fees[size] ?? "?"}`,
  );
}

function Part({
  n,
  title,
  wide,
  children,
}: {
  n: number;
  title: string;
  /** Use the full width (tables). */
  wide?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="flex gap-4 sm:gap-5">
      <span className="bg-surface-raised text-muted mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full text-[13px] font-semibold">
        {n}
      </span>
      <div className={cn("min-w-0 flex-1 space-y-4", !wide && "max-w-3xl")}>
        <h3 className="text-[20px] leading-snug font-semibold tracking-tight">{title}</h3>
        {children}
      </div>
    </div>
  );
}

function Box({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="border-border bg-surface-raised/40 space-y-3 rounded-xl border p-5 text-[15px] leading-7">
      <p className="text-[16px] font-semibold">{title}</p>
      {children}
    </div>
  );
}

function Tr({ label, cells }: { label: string; cells: string[] }) {
  return (
    <tr className="border-border border-t">
      <td className="text-muted px-5 py-4 font-medium whitespace-nowrap">{label}</td>
      {cells.map((c, i) => (
        <td key={i} className="px-5 py-4">
          {c}
        </td>
      ))}
    </tr>
  );
}
