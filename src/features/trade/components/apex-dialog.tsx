"use client";
/**
 * The Apex screen (opened from Settings > Your level and the menus).
 *
 *   On your Apex account   status (locked forever), today's limits, the
 *                          monthly statement, the rules and why.
 *   Apex elsewhere         "Your Apex account is X", trade on it.
 *   No Apex yet            what Apex is (each rule with its why), how close
 *                          you are to earning it, then: a short check that you
 *                          understand, your deposit, what the money means to
 *                          you, and the final "no way back" step.
 */
import { Award, Check, Lock, Mountain, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { formatMoney } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useNow } from "@/features/plan/use-now";
import {
  APEX_MIN_TRADING_DAYS,
  APEX_TARGET_PERCENT,
  wildRound,
  APEX_COOL_OFF_MIN,
  APEX_DAILY_LOSS_PERCENT,
  APEX_MONTHLY_OPTIONS,
  APEX_MAX_RISK_PERCENT,
  APEX_QUIZ,
  APEX_RULES,
  APEX_WILD_DAYS,
  closeApex,
  monthlyStatements,
  useApexOpen,
} from "../apex";
import {
  apexAccessNow,
  graduateToApex,
  peekAccount,
  setApexStopRule,
  settleApexDeposits,
  switchAccount,
  useAccounts,
  usePaperAccount,
} from "../paper-engine";
import { daysBetween, recordLine, useWildRecord, type WildRecordEntry } from "../wild";
import { CertificateFrame } from "@/features/challenge/components/certificate";

const day = (ms: number) =>
  new Date(ms).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
const whole = (n: number) => formatMoney(n).replace(".00", "");

export function ApexDialog() {
  const open = useApexOpen();
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        closeApex();
      }}
      onClick={(e) => {
        if (e.target === ref.current) closeApex();
      }}
      aria-labelledby="apex-title"
      className="bg-surface text-foreground border-border m-auto max-h-[calc(100dvh-2rem)] w-[min(36rem,calc(100vw-2rem))] overflow-y-auto rounded-xl border p-0 backdrop:bg-black/40 backdrop:backdrop-blur-[2px]"
    >
      {open && <ApexBody />}
    </dialog>
  );
}

function ApexBody() {
  const accounts = useAccounts();
  const record = useWildRecord().filter((e) => e.level === "apex" || e.how === "graduated");
  const info = accounts.list.find((x) => x.id === accounts.active) ?? accounts.list[0];
  const onApex = !!info.wild?.apex;
  const otherApex = accounts.list.find((x) => x.wild?.apex && !x.wild.blownAt && x.id !== info.id);
  // The latest time you earned Apex (graduated from Wild): its certificate.
  const graduated = record.filter((e) => e.how === "graduated").at(-1);

  return (
    <div className="p-5">
      <div className="flex items-start gap-3">
        <span className="bg-brand grid size-10 shrink-0 place-items-center rounded-full">
          <Mountain className="size-5 text-white" aria-hidden />
        </span>
        <div className="min-w-0 flex-1">
          <h2 id="apex-title" className="text-[16px] font-semibold">
            Apex
          </h2>
          <p className="text-muted mt-0.5 text-[12.5px] leading-snug">
            The level that feels real. You earn your way in, it&apos;s locked from the first second,
            and it trades like real money does.
          </p>
          <Link
            href="/guide#apex"
            onClick={closeApex}
            className="text-brand-ink mt-1 inline-block text-[12px] font-medium underline underline-offset-2"
          >
            Explain it simply
          </Link>
        </div>
        <button
          type="button"
          onClick={closeApex}
          aria-label="Close"
          className="text-muted hover:text-foreground grid size-7 place-items-center rounded-md"
        >
          <X className="size-4" />
        </button>
      </div>

      {onApex ? (
        <OnApex />
      ) : otherApex ? (
        <div className="border-border mt-5 rounded-lg border p-3">
          <p className="text-[13px] font-semibold">Your Apex account is {otherApex.name}</p>
          <p className="text-muted mt-0.5 text-[12px] leading-relaxed">
            One Apex account at a time. It&apos;s locked, so it&apos;s yours for good.
          </p>
          <button
            type="button"
            onClick={() => switchAccount(otherApex.id)}
            className="bg-brand mt-3 h-10 w-full rounded-md text-[13px] font-semibold text-white hover:opacity-90"
          >
            Trade on {otherApex.name}
          </button>
        </div>
      ) : (
        <GetIn />
      )}

      <Rules open={!onApex} />

      {graduated && <ApexCertificateButton entry={graduated} />}

      <div className="border-border mt-5 border-t pt-4">
        <p className="text-[13px] font-semibold">Your Apex record</p>
        {record.length ? (
          <ul className="mt-2 space-y-1.5">
            {record.map((e) => (
              <li key={e.id} className="text-[12.5px] leading-snug">
                <span
                  className={
                    e.how === "blown"
                      ? "text-loss"
                      : e.how === "graduated"
                        ? "font-medium"
                        : "text-muted"
                  }
                >
                  {recordLine(e)}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-muted mt-1 text-[12.5px]">Nothing yet.</p>
        )}
      </div>
    </div>
  );
}

/** The rules, each with the real-money habit it trains. */
function Rules({ open }: { open: boolean }) {
  return (
    <details open={open} className="group border-border mt-5 border-t pt-4">
      <summary className="cursor-pointer list-none text-[13px] font-semibold">
        The {APEX_RULES.length} rules, and why each one exists
        <span className="text-muted ml-1.5 text-[11.5px] font-normal group-open:hidden">Show</span>
      </summary>
      <ol className="mt-3 space-y-3.5">
        {APEX_RULES.map((r, i) => (
          <li key={r.title} className="flex gap-3">
            <span className="text-brand-ink w-4 shrink-0 text-[12px] font-semibold tabular-nums">
              {i + 1}
            </span>
            <div className="min-w-0">
              <p className="text-[13px] font-semibold">{r.title}</p>
              <p className="mt-0.5 text-[12px] leading-relaxed">{r.text}</p>
              <p className="text-muted mt-1 text-[11.5px] leading-relaxed">
                <span className="text-foreground font-medium">Why: </span>
                {r.why}
              </p>
            </div>
          </li>
        ))}
      </ol>
    </details>
  );
}

// ---------------------------------------------------------------------------
// Getting in
// ---------------------------------------------------------------------------

function GetIn() {
  const now = useNow();
  const accounts = useAccounts(); // re-check when accounts change
  const access = now ? apexAccessNow(now) : null;
  const wild = accounts.list.find(
    (x) => x.wild && !x.wild.apex && !x.wild.blownAt && !x.wild.graduatedAt,
  );
  const ws = wild ? peekAccount(wild.id) : undefined;
  const round =
    wild?.wild && ws && now
      ? wildRound({
          ...wild.wild,
          start: ws.startingBalance,
          balance: ws.balance,
          now,
          tradeTimes: ws.closed.map((t) => t.openedAt),
        })
      : undefined;
  const daysAlive = round?.days ?? 0;
  const nothingOpen = !!ws && ws.positions.length + ws.pending.length === 0;

  const [step, setStep] = useState<"look" | "quiz" | "setup">("look");
  const [answers, setAnswers] = useState<(number | undefined)[]>([]);
  const [checked, setChecked] = useState(false);
  const [name, setName] = useState("");
  const [meaning, setMeaning] = useState("");
  const [monthly, setMonthly] = useState<number>(0);
  const [sure, setSure] = useState(false);

  const allRight = APEX_QUIZ.every((q, i) => answers[i] === q.answer);
  const dayOfMonth = now ? new Date(now).getDate() : 1;

  return (
    <div className="mt-5">
      {/* How close you are */}
      <div className="border-border rounded-lg border p-3">
        <p className="text-[13px] font-semibold">Earn your way in</p>
        <p className="text-muted mt-0.5 text-[12px] leading-relaxed">
          You don&apos;t buy Apex, you graduate to it. Your Wild account&apos;s money moves in:
          exactly what you grew, no more.
        </p>
        <ul className="mt-2.5 space-y-2 text-[12.5px]">
          <Need done={!!wild} text={wild ? `Wild account: ${wild.name}` : "Have a Wild account"} />
          <li>
            <Need
              done={daysAlive >= APEX_WILD_DAYS}
              text={`${APEX_WILD_DAYS} days in a row above your line${round ? ` (${formatMoney(round.line)})` : ""}: ${Math.min(daysAlive, APEX_WILD_DAYS)} so far${round?.belowLine ? ", paused while below it" : ""}`}
            />
            <div className="bg-foreground/10 mt-1.5 ml-6 h-1.5 overflow-hidden rounded-full">
              <div
                className="bg-brand h-full rounded-full"
                style={{ width: `${Math.min(100, (daysAlive / APEX_WILD_DAYS) * 100)}%` }}
              />
            </div>
          </li>
          <Need
            done={!!round?.tradingDaysDone}
            text={`Trade on at least ${APEX_MIN_TRADING_DAYS} different days: ${Math.min(round?.tradingDays ?? 0, APEX_MIN_TRADING_DAYS)} so far`}
          />
          <Need
            done={!!round?.targetHit}
            text={
              round && ws
                ? `End at least ${APEX_TARGET_PERCENT}% up: ${formatMoney(round.target)} (now ${formatMoney(ws.balance)})`
                : `End at least ${APEX_TARGET_PERCENT}% up`
            }
          />
          <Need done={nothingOpen} text="No open trades or orders in Wild" />
        </ul>
        {access && !access.ok && (
          <p className="text-muted mt-3 text-[12px] leading-relaxed">{access.reason}</p>
        )}
      </div>

      {access?.ok && step === "look" && (
        <button
          type="button"
          onClick={() => setStep("quiz")}
          className="bg-brand mt-4 h-10 w-full rounded-md text-[13px] font-semibold text-white hover:opacity-90"
        >
          You&apos;ve earned it. Check you understand the rules
        </button>
      )}

      {/* A short check: every answer right */}
      {access?.ok && step === "quiz" && (
        <div className="mt-4 space-y-4">
          <p className="text-[13px] font-semibold">Quick check: get all {APEX_QUIZ.length} right</p>
          {APEX_QUIZ.map((q, i) => (
            <fieldset key={q.q}>
              <legend className="text-[12.5px] font-medium">
                {i + 1}. {q.q}
              </legend>
              <div className="mt-1.5 space-y-1">
                {q.options.map((o, j) => {
                  const picked = answers[i] === j;
                  const wrong = checked && picked && j !== q.answer;
                  return (
                    <button
                      key={o}
                      type="button"
                      aria-pressed={picked}
                      onClick={() => {
                        const next = [...answers];
                        next[i] = j;
                        setAnswers(next);
                        setChecked(false);
                      }}
                      className={cn(
                        "block w-full rounded-md border px-3 py-2 text-left text-[12.5px]",
                        wrong
                          ? "border-loss bg-loss/10"
                          : picked
                            ? "border-brand bg-brand/10"
                            : "border-border hover:bg-foreground/5",
                      )}
                    >
                      {o}
                    </button>
                  );
                })}
              </div>
            </fieldset>
          ))}
          {checked && !allRight && (
            <p className="text-loss text-[12.5px]">
              Not quite. Read the rules below again: the answers are all there.
            </p>
          )}
          <button
            type="button"
            onClick={() => (allRight ? setStep("setup") : setChecked(true))}
            disabled={answers.filter((a) => a !== undefined).length < APEX_QUIZ.length}
            className="bg-brand h-10 w-full rounded-md text-[13px] font-semibold text-white hover:opacity-90 disabled:opacity-40"
          >
            Check my answers
          </button>
        </div>
      )}

      {/* Graduate: name, what it means, the monthly deposit, the last step */}
      {access?.ok && step === "setup" && (
        <div className="mt-4">
          <p className="text-[13px] font-semibold">All right. Now set it up</p>
          <div className="bg-foreground/[0.04] mt-3 rounded-lg px-3 py-2.5">
            <p className="text-muted text-[11.5px]">Apex starts with</p>
            <p className="text-[20px] font-semibold tabular-nums">{formatMoney(access.amount)}</p>
            <p className="text-muted text-[11.5px]">
              Your Wild balance. It moves over, and {wild?.name ?? "Wild"} closes as a win on your
              record.
            </p>
          </div>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={24}
            placeholder="Apex"
            aria-label="Account name"
            className="border-border focus:border-brand mt-3 h-9 w-full rounded-md border bg-transparent px-2.5 text-[13px] outline-none"
          />
          <label className="mt-3 block">
            <span className="text-muted text-[11.5px]">
              What is this money in your life? (Losses will show as a share of it.)
            </span>
            <input
              value={meaning}
              onChange={(e) => setMeaning(e.target.value)}
              maxLength={60}
              placeholder="my transport money for a month"
              className="border-border focus:border-brand mt-1.5 h-9 w-full rounded-md border bg-transparent px-2.5 text-[13px] outline-none"
            />
          </label>
          <p className="text-muted mt-3 mb-1.5 text-[11.5px]">
            Monthly deposit: what you&apos;d really save each month. Set once, never changed.
          </p>
          <div className="grid grid-cols-7 gap-1.5">
            {APEX_MONTHLY_OPTIONS.map((amount) => (
              <button
                key={amount}
                type="button"
                onClick={() => setMonthly(amount)}
                aria-pressed={monthly === amount}
                className={cn(
                  "h-9 rounded-md border text-[12px] font-semibold tabular-nums",
                  monthly === amount
                    ? "border-brand bg-brand/10"
                    : "border-border hover:bg-foreground/5",
                )}
              >
                {amount ? whole(amount) : "None"}
              </button>
            ))}
          </div>
          <p className="text-muted mt-1.5 text-[11.5px]">
            {monthly
              ? `${whole(monthly)} arrives on the ${ordinal(dayOfMonth)} of every month.`
              : "No new money: Apex only grows from your trading."}
          </p>
          <label className="bg-brand/10 mt-4 flex items-start gap-2 rounded-lg p-3 text-[12.5px] leading-relaxed">
            <input
              type="checkbox"
              checked={sure}
              onChange={(e) => setSure(e.target.checked)}
              className="mt-0.5 accent-[var(--color-brand)]"
            />
            <span>
              I understand: this account is <b>locked from the first second</b>. No reset, no
              top-up, no delete, no way out. If I lose 30% of what I put in, it&apos;s blown and on
              my record.
            </span>
          </label>
          <button
            type="button"
            disabled={!sure}
            onClick={() => {
              graduateToApex({ name, meaning, monthly });
              closeApex();
            }}
            className="bg-brand mt-3 flex h-10 w-full items-center justify-center gap-1.5 rounded-md text-[13px] font-semibold text-white hover:opacity-90 disabled:opacity-40"
          >
            <Lock className="size-3.5" /> Graduate to Apex with {formatMoney(access.amount)}. Locked
            forever
          </button>
        </div>
      )}
    </div>
  );
}

const ordinal = (n: number) => {
  const s = n % 100 >= 11 && n % 100 <= 13 ? "th" : ({ 1: "st", 2: "nd", 3: "rd" }[n % 10] ?? "th");
  return `${n}${s}`;
};

function Need({ done, text }: { done: boolean; text: string }) {
  return (
    <span className="flex items-center gap-2">
      <span
        className={cn(
          "grid size-4 shrink-0 place-items-center rounded-full",
          done ? "bg-brand" : "border-border border",
        )}
      >
        {done && <Check className="size-3 text-white" />}
      </span>
      <span className={done ? "" : "text-muted"}>{text}</span>
    </span>
  );
}

// ---------------------------------------------------------------------------
// On your Apex account
// ---------------------------------------------------------------------------

function OnApex() {
  useEffect(() => settleApexDeposits(), []); // a deposit may have come due
  const accounts = useAccounts();
  const s = usePaperAccount();
  const now = useNow();
  const info = accounts.list.find((x) => x.id === accounts.active)!;
  const w = info.wild!;
  const statements = monthlyStatements(s.balance, s.closed, w.deposits);
  const todayPnl = now
    ? s.closed
        .filter((t) => new Date(t.closedAt).toDateString() === new Date(now).toDateString())
        .reduce((x, t) => x + t.pnl, 0)
    : 0;
  const dayStart = s.balance - todayPnl;
  const lossLeft = Math.max(0, (dayStart * APEX_DAILY_LOSS_PERCENT) / 100 + Math.min(0, todayPnl));
  const lastLoss = s.closed.find((t) => t.pnl < 0)?.closedAt;
  const coolLeft =
    lastLoss && now ? Math.ceil((lastLoss + APEX_COOL_OFF_MIN * 60_000 - now) / 60_000) : 0;

  return (
    <div className="mt-5">
      <div className="border-border flex items-center gap-3 rounded-lg border p-3">
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-semibold">{info.name}</p>
          <p className="text-muted text-[12px]">
            Since {day(w.since)} · put in {formatMoney(s.startingBalance)} · now{" "}
            <span className="text-foreground font-medium">{formatMoney(s.balance)}</span>
          </p>
          {w.meaning && <p className="text-muted mt-0.5 text-[12px]">This money is {w.meaning}.</p>}
          <p className="text-muted mt-0.5 text-[12px]">
            {w.monthly
              ? `Monthly deposit: ${whole(w.monthly)}, on the ${ordinal(new Date(w.since).getDate())} of every month. Set for good.`
              : "No monthly deposit: Apex grows only from your trading."}
          </p>
        </div>
        <span className="bg-brand flex items-center gap-1 rounded-full px-2.5 py-1 text-[11.5px] font-semibold text-white">
          <Lock className="size-3" aria-hidden /> Locked forever
        </span>
      </div>

      {w.blownAt ? (
        <p className="bg-loss/10 text-loss mt-3 rounded-lg px-3 py-2 text-[12.5px] leading-relaxed">
          Blown on {day(w.blownAt)}. It stays exactly like this, on your record. Start a new Wild
          account and climb again: Apex opens again 30 days after it was blown.
        </p>
      ) : (
        <div className="mt-3 grid grid-cols-3 gap-2 text-center">
          <Stat
            label="Max risk a trade"
            value={formatMoney((s.balance * APEX_MAX_RISK_PERCENT) / 100)}
          />
          <Stat label="Can still lose today" value={formatMoney(lossLeft)} />
          <Stat label="Cool-off" value={coolLeft > 0 ? `${coolLeft} min` : "Ready"} />
        </div>
      )}

      {!w.blownAt && (
        <div className="border-border mt-3 flex items-start justify-between gap-3 rounded-lg border p-3">
          <div className="min-w-0">
            <p className="text-[13px] font-semibold">Stops only get tighter</p>
            <p className="text-muted mt-0.5 text-[12px] leading-relaxed">
              {w.looseStops === false
                ? "On: a stop can move toward safety, never further away. Real brokers don't force this; it's a lock you chose."
                : "Off (like a real broker): you can move a stop further away. Jaguar shows the extra risk first, never past 2%, and notes it in your journal."}
            </p>
          </div>
          <div className="bg-foreground/[0.06] flex shrink-0 rounded-md p-0.5 text-[12px] font-medium">
            {[
              { on: false, label: "Off, warn me" },
              { on: true, label: "On, lock it" },
            ].map((o) => (
              <button
                key={o.label}
                type="button"
                aria-pressed={(w.looseStops === false) === o.on}
                onClick={() => setApexStopRule(info.id, o.on)}
                className={cn(
                  "rounded px-2.5 py-1",
                  (w.looseStops === false) === o.on ? "bg-surface text-foreground" : "text-muted",
                )}
              >
                {o.label}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="mt-5">
        <p className="text-[13px] font-semibold">Monthly statement</p>
        {statements.length ? (
          <div className="border-border mt-2 overflow-x-auto rounded-lg border">
            <table className="w-full text-[12px] tabular-nums">
              <thead className="text-muted">
                <tr className="border-border border-b">
                  {["Month", "Start", "Deposits", "Trades", "Won", "Costs", "Result", "End"].map(
                    (h) => (
                      <th key={h} className="px-2.5 py-2 text-left font-medium">
                        {h}
                      </th>
                    ),
                  )}
                </tr>
              </thead>
              <tbody>
                {statements.map((m) => (
                  <tr key={m.key} className="border-border border-b last:border-0">
                    <td className="px-2.5 py-2 font-medium whitespace-nowrap">{m.label}</td>
                    <td className="px-2.5 py-2">{formatMoney(m.start)}</td>
                    <td className="px-2.5 py-2">
                      {m.deposits ? `+${formatMoney(m.deposits)}` : "–"}
                    </td>
                    <td className="px-2.5 py-2">{m.trades}</td>
                    <td className="px-2.5 py-2">{m.wins}</td>
                    <td className="px-2.5 py-2">{formatMoney(m.costs)}</td>
                    <td
                      className={cn(
                        "px-2.5 py-2 font-semibold",
                        m.net > 0 ? "text-profit" : m.net < 0 ? "text-loss" : "",
                      )}
                    >
                      {m.net > 0 ? "+" : m.net < 0 ? "−" : ""}
                      {formatMoney(Math.abs(m.net))}
                    </td>
                    <td className="px-2.5 py-2 font-medium">{formatMoney(m.end)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-muted mt-1 text-[12.5px]">
            Your first statement appears after your first closed trade.
          </p>
        )}
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-foreground/[0.04] rounded-lg px-2 py-2">
      <p className="text-muted text-[11px]">{label}</p>
      <p className="mt-0.5 text-[13px] font-semibold tabular-nums">{value}</p>
    </div>
  );
}

/** Earned Apex: the certificate, same design as the challenge one. */
function ApexCertificateButton({ entry }: { entry: WildRecordEntry }) {
  const [open, setOpen] = useState(false);
  const days = daysBetween(entry.since, entry.endedAt);
  const gain = ((entry.finalBalance - entry.startingBalance) / entry.startingBalance) * 100;
  const usd = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="border-border hover:border-brand mt-5 flex w-full items-center gap-3 rounded-lg border p-3 text-left"
      >
        <Award className="text-brand size-5 shrink-0" aria-hidden />
        <span className="min-w-0 flex-1">
          <span className="block text-[13px] font-semibold">See your Apex certificate</span>
          <span className="text-muted block text-[12px]">
            You earned Apex on{" "}
            {new Date(entry.endedAt).toLocaleDateString("en-GB", {
              day: "numeric",
              month: "long",
              year: "numeric",
            })}
            . Print it or save it as a PDF.
          </span>
        </span>
      </button>
      {open && (
        <CertificateFrame
          onClose={() => setOpen(false)}
          title="Apex certificate"
          at={entry.endedAt}
          id={`JG-APEX-${entry.endedAt.toString(36).toUpperCase().slice(-6)}`}
          seal={["Apex", "Earned in Wild"]}
          text={`for earning Apex, Jaguar's highest level: ${APEX_WILD_DAYS} days in Wild without going below the line, finishing at least ${APEX_TARGET_PERCENT}% up. Money that was locked, with no reset and no way out, handled like real money.`}
          facts={[
            ["Wild start", usd(entry.startingBalance)],
            ["Moved to Apex", usd(entry.finalBalance)],
            ["Grew", `${gain >= 0 ? "+" : ""}${gain.toFixed(1)}%`],
            ["Days in Wild", String(days)],
          ]}
          fine="Practice with simulated money on Jaguar. Not a guarantee of results with real money."
        />
      )}
    </>
  );
}
