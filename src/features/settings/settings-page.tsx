"use client";
/**
 * Settings (/settings): the preferences Jaguar remembers, in one place, in
 * plain words. Everything saves instantly in this browser.
 *
 *   Your level      Cub, Wild, Apex (see level-card.tsx)
 *   Appearance      light / dark
 *   Trading         ask before every order, default leverage, volume bars
 *   Risk            a pointer to your guardrails in Strategy
 *   Help & tips     bring back the beginner explainers you closed
 *   Your data       where it lives
 *   Backup          download all your data as one file, and restore it
 *   Check my record the server referee checks your trades (features/security)
 */
import { NEWS_LOCK_CHOICES, NEWS_LOCK_MIN_PREF, NEWS_LOCK_PREF } from "@/features/news/news-lock";
import { CURRENCIES } from "@/features/currency/currency";
import {
  useCurrencyPref,
  useLocalCurrency,
  useLocalMoney,
} from "@/features/currency/use-local-money";
import { ArrowRight, Check, Moon, ShieldCheck, Sun } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toggleTheme, useIsDark } from "@/components/theme/theme-toggle";
import { PLAN_SECTION } from "@/config/site";
import { cn } from "@/lib/utils";
import { Switch } from "@/features/plan/components/plan-page";
import { DEFAULT_LEVERAGE, LEVERAGE_OPTIONS } from "@/features/trade/paper-account";
import { HYPE_PREF } from "@/features/dashboard/hype";
import { prefChanged, useLocalPref } from "@/features/trade/use-local-pref";
import { FEELING_CHECK_PREF } from "@/features/journal/components/feeling-check";
import { WIN_CARD_PREF } from "@/features/trade/components/win-card";
import {
  TARGET_NEAR_AT_PREF,
  TARGET_NEAR_PREF,
  TARGET_NEAR_STEPS,
} from "@/features/trade/target-near";
import {
  callName,
  GREETINGS,
  TONES,
  WIN_GREETING_PREF,
  WIN_NAME_PREF,
  WIN_QUOTES_PREF,
  WIN_TONE_PREF,
  type Greeting,
  type Tone,
} from "@/features/trade/win-greeting";
import { LOST_SETUP_PREF } from "@/features/hunt/lost-setups";
import { NEWS_HEADS_UP_PREF } from "@/features/news/components/news-heads-up";
import { LevelCard } from "./level-card";
import { setFocus, useFocus } from "@/features/challenge/focus";
import { ProfileCard } from "./profile-card";
import { ProvenTrades } from "@/features/security/components/proven-trades";
import { RecordCheck } from "@/features/security/components/record-check";
import { BackupCard } from "@/features/backup/components/backup-card";

/** Explainers a beginner may have closed; clearing these shows them again. */
const TIP_KEYS = ["jaguar-journal-r-explained"];
/** How long "Done, tips are back" shows before the button is ready again. */
const TIPS_DONE_MS = 2500;
const SESSION_TIP_KEYS = ["jaguar-routine-dismissed"];

export function SettingsPage() {
  const focus = useFocus();
  const dark = useIsDark();
  const [skipConfirm, setSkipConfirm] = useLocalPref<boolean>(
    "jaguar-trade-skip-order-confirm",
    false,
  );
  const [leverage, setLeverage] = useLocalPref<number>(
    "jaguar-leverage-crypto",
    DEFAULT_LEVERAGE.crypto,
  );
  const [showVolume, setShowVolume] = useLocalPref<boolean>("jaguar-show-volume", false);
  const [feelingCheck, setFeelingCheck] = useLocalPref<boolean>(FEELING_CHECK_PREF, true);
  const [winCard, setWinCard] = useLocalPref<boolean>(WIN_CARD_PREF, true);
  const [lostCheck, setLostCheck] = useLocalPref<boolean>(LOST_SETUP_PREF, true);
  const [newsHeadsUp, setNewsHeadsUp] = useLocalPref<boolean>(NEWS_HEADS_UP_PREF, true);
  const [newsLock, setNewsLock] = useLocalPref<string>(NEWS_LOCK_PREF, "warn");
  const [newsLockMin, setNewsLockMin] = useLocalPref<number>(NEWS_LOCK_MIN_PREF, 10);
  const [tipsBack, setTipsBack] = useState(false);

  function bringTipsBack() {
    try {
      TIP_KEYS.forEach((k) => {
        localStorage.removeItem(k);
        prefChanged(k); // a tip already on screen elsewhere comes back at once
      });
      SESSION_TIP_KEYS.forEach((k) => sessionStorage.removeItem(k));
    } catch {
      /* storage blocked: nothing was hidden anyway */
    }
    // A one-time action, not a switch: say "Done" for a moment, then the
    // button is ready again (it looked stuck when it stayed greyed out).
    setTipsBack(true);
    window.setTimeout(() => setTipsBack(false), TIPS_DONE_MS);
  }

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div>
        <h1 className="text-[20px] font-semibold tracking-tight">Settings</h1>
        <p className="text-muted text-[13px]">Changes save straight away, in this browser.</p>
      </div>

      <ProfileCard />

      <Card title="What you're here for">
        <Row
          label="Jaguar for"
          hint="Challenges puts challenges first. Nothing is locked: everything stays one click away."
        >
          <div className="bg-foreground/[0.05] flex rounded-full p-0.5">
            {(
              [
                ["challenges", "Challenges"],
                ["everything", "Everything"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                aria-pressed={focus === id}
                onClick={() => setFocus(id)}
                className={cn(
                  "h-7 rounded-full px-3 text-[12px] font-medium",
                  focus === id || (id === "everything" && focus === null)
                    ? "bg-surface shadow-sm"
                    : "text-muted",
                )}
              >
                {label}
              </button>
            ))}
          </div>
        </Row>
      </Card>

      <LevelCard />

      <Card title="Appearance">
        <Row label="Theme" hint="Light is easier in daylight, dark is easier at night.">
          <div className="bg-foreground/[0.05] flex rounded-full p-0.5">
            {[
              { on: !dark, label: "Light", icon: Sun },
              { on: dark, label: "Dark", icon: Moon },
            ].map((o) => (
              <button
                key={o.label}
                type="button"
                aria-pressed={o.on}
                onClick={() => !o.on && toggleTheme()}
                className={cn(
                  "flex h-7 items-center gap-1.5 rounded-full px-3 text-[12px] font-medium",
                  o.on
                    ? "bg-surface text-foreground shadow-sm"
                    : "text-muted hover:text-foreground",
                )}
              >
                <o.icon className="size-3.5" /> {o.label}
              </button>
            ))}
          </div>
        </Row>
      </Card>

      <Card title="Your currency">
        <CurrencyRow />
      </Card>

      <Card title="Trading">
        <Row
          label="Ask before placing an order"
          hint="A last check with your risk and target before the order goes in. Recommended while you learn."
        >
          <Switch on={!skipConfirm} onChange={(on) => setSkipConfirm(!on)} />
        </Row>
        <Row
          label="Leverage for crypto"
          hint="Changes how much margin a trade holds, not how much it can lose: your stop and risk % decide that."
        >
          <div className="bg-foreground/[0.05] flex rounded-full p-0.5">
            {LEVERAGE_OPTIONS.map((x) => (
              <button
                key={x}
                type="button"
                aria-pressed={leverage === x}
                onClick={() => setLeverage(x)}
                className={cn(
                  "tabular h-7 min-w-9 rounded-full px-2 text-[12px] font-medium",
                  leverage === x
                    ? "bg-surface text-foreground shadow-sm"
                    : "text-muted hover:text-foreground",
                )}
              >
                {x}:1
              </button>
            ))}
          </div>
        </Row>
        <Row
          label="Ask how I feel after each trade"
          hint="A quick emoji pick when a trade closes, saved to your journal. Helps you spot revenge trading early."
        >
          <Switch on={feelingCheck} onChange={setFeelingCheck} />
        </Row>
        <Row
          label="Show a card when I win"
          hint="When a trade closes in profit: what you made, in your currency, and why it worked (your plan, your target, how many times your risk)."
        >
          <Switch on={winCard} onChange={setWinCard} />
        </Row>
        {winCard && <GreetingRow />}
        <HypeRow />
        <TargetNearRow />
        <Row
          label="Warn me about setups I lost on"
          hint="Before an order, Jaguar compares the chart with the chart before your recent losing trades. If it looks very alike, you see both side by side and choose."
        >
          <Switch on={lostCheck} onChange={setLostCheck} />
        </Row>
        <Row
          label="Big news heads-up"
          hint="On the Trade screen, a note when a big report for your market is due in the next 30 minutes."
        >
          <Switch on={newsHeadsUp} onChange={setNewsHeadsUp} />
        </Row>
        <Row
          label="Around big news"
          hint={
            newsLock === "lock"
              ? `No new orders from ${newsLockMin} minutes before a big report for your market until ${newsLockMin} minutes after. Open trades keep running.`
              : "Jaguar only warns you. Choose Lock to stop new orders around big news, like a pro's rule."
          }
        >
          <div className="flex items-center gap-2">
            {newsLock === "lock" && (
              <select
                value={newsLockMin}
                onChange={(e) => setNewsLockMin(Number(e.target.value))}
                aria-label="Minutes before and after the news"
                className="border-border bg-surface h-8 rounded-md border px-2 text-[12.5px]"
              >
                {NEWS_LOCK_CHOICES.map((m) => (
                  <option key={m} value={m}>
                    {m} min
                  </option>
                ))}
              </select>
            )}
            <div className="bg-foreground/[0.05] flex rounded-full p-0.5">
              {(["warn", "lock"] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  aria-pressed={newsLock === v}
                  onClick={() => setNewsLock(v)}
                  className={cn(
                    "flex h-7 items-center rounded-full px-3 text-[12px] font-medium",
                    newsLock === v
                      ? "bg-surface text-foreground shadow-sm"
                      : "text-muted hover:text-foreground",
                  )}
                >
                  {v === "warn" ? "Just warn me" : "Lock new orders"}
                </button>
              ))}
            </div>
          </div>
        </Row>
        <Row label="Volume bars on the chart" hint="How much was traded in each candle.">
          <Switch on={showVolume} onChange={setShowVolume} />
        </Row>
      </Card>

      <Card title="Risk management">
        <Link
          href="/plan"
          className="hover:bg-foreground/[0.03] -mx-2 flex items-center gap-3 rounded-lg px-2 py-2"
        >
          <ShieldCheck className="text-muted size-5 shrink-0" />
          <span className="min-w-0 flex-1">
            <span className="block text-[13px] font-medium">Your guardrails</span>
            <span className="text-muted block text-[12px]">
              Risk per trade, trades a day, daily loss limit and more live in {PLAN_SECTION}.
            </span>
          </span>
          <ArrowRight className="text-muted size-4" />
        </Link>
      </Card>

      <Card title="Help & tips">
        <Row
          label="Show the beginner tips again"
          hint="Brings back the explainers you closed, like what R means and the start-of-session reminder."
        >
          <button
            type="button"
            onClick={bringTipsBack}
            className="border-border hover:bg-foreground/[0.04] flex h-8 items-center gap-1.5 rounded-md border px-3 text-[12px] font-medium disabled:opacity-70"
          >
            {tipsBack ? (
              <>
                <Check className="size-3.5" /> Done, tips are back
              </>
            ) : (
              "Show again"
            )}
          </button>
        </Row>
      </Card>

      <Card title="Your data">
        <p className="text-muted text-[12.5px] leading-relaxed">
          Your paper accounts, trades, journal and plans are saved in this browser and copied to
          your account, so they follow you to another device when you sign in. Only you can read
          them.
        </p>
      </Card>

      <Card title="Backup">
        <BackupCard />
      </Card>

      <Card title="Check my record">
        <ProvenTrades />
        <RecordCheck />
      </Card>
    </div>
  );
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="border-border bg-surface rounded-xl border px-4 py-3">
      <h2 className="text-muted pb-1 text-[10.5px] font-semibold tracking-[0.1em] uppercase">
        {title}
      </h2>
      <div className="divide-border divide-y">{children}</div>
    </section>
  );
}

function Row({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-center gap-4 py-3">
      <div className="min-w-0 flex-1">
        <p className="text-[13px] font-medium">{label}</p>
        {hint && <p className="text-muted text-[12px] leading-snug">{hint}</p>}
      </div>
      {children}
    </div>
  );
}

/** "Your take profit is close": on or off, and how close. */
function TargetNearRow() {
  const [on, setOn] = useLocalPref<boolean>(TARGET_NEAR_PREF, true);
  const [at, setAt] = useLocalPref<number>(TARGET_NEAR_AT_PREF, 80);
  return (
    <Row
      label="Tell me when my take profit is close"
      hint="Once per trade, with the alert sound: so you can still move your target if the move has more room, even without an alert."
    >
      <div className="flex items-center gap-2">
        {on && (
          <select
            value={at}
            onChange={(e) => setAt(Number(e.target.value))}
            aria-label="How close"
            className="border-border bg-surface h-8 rounded-md border px-2 text-[12.5px]"
          >
            {TARGET_NEAR_STEPS.map((s) => (
              <option key={s} value={s}>
                {s}% of the way
              </option>
            ))}
          </select>
        )}
        <Switch on={on} onChange={setOn} />
      </div>
    </Row>
  );
}

/** The morning hype on a streak (dashboard/hype.ts). */
function HypeRow() {
  const [pref, setPref] = useLocalPref<string>(HYPE_PREF, "on");
  return (
    <Row
      label="Morning hype"
      hint="When you've shown up 2 days or more in a row, the first visit of the day opens with a short push to keep going."
    >
      <Switch on={pref !== "off"} onChange={(on) => setPref(on ? "on" : "off")} />
    </Row>
  );
}

/** How the win card talks to you: greeting, tone, and your own quotes. */
function GreetingRow() {
  const [greeting, setGreeting] = useLocalPref<Greeting>(WIN_GREETING_PREF, "unset");
  const [name, setName] = useLocalPref<string>(WIN_NAME_PREF, "");
  const [tone, setTone] = useLocalPref<Tone>(WIN_TONE_PREF, "calm");
  const [quotes, setQuotes] = useLocalPref<string>(WIN_QUOTES_PREF, "");
  const example = TONES.find((t) => t.value === tone)!.example;
  const who = callName(greeting, name);
  return (
    <div className="space-y-3 py-3">
      <div className="flex items-center gap-4">
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-medium">What Jaguar calls you</p>
          <p className="text-muted text-[12px] leading-snug">
            &ldquo;{who ? `${who}, you` : "You"} cashed out GH&#8373;1,050&rdquo;. Only what you
            pick here, never a guess.
          </p>
        </div>
        {greeting === "name" && (
          <input
            value={name}
            onChange={(e) => setName(e.target.value.slice(0, 20))}
            placeholder="Your name"
            aria-label="Your name on the win card"
            className="border-border bg-surface h-8 w-28 rounded-md border px-2 text-[12.5px]"
          />
        )}
        <select
          value={greeting === "unset" ? "plain" : greeting}
          onChange={(e) => setGreeting(e.target.value as Greeting)}
          aria-label="What Jaguar calls you"
          className="border-border bg-surface h-8 rounded-md border px-2 text-[12.5px]"
        >
          {GREETINGS.map((g) => (
            <option key={g.value} value={g.value}>
              {g.label}
            </option>
          ))}
        </select>
      </div>
      <div>
        <p className="text-[13px] font-medium">How Jaguar talks to you</p>
        <div
          role="radiogroup"
          aria-label="Tone"
          className="bg-foreground/[0.04] mt-1.5 grid grid-cols-4 gap-1 rounded-lg p-1"
        >
          {TONES.map((t) => (
            <button
              key={t.value}
              type="button"
              role="radio"
              aria-checked={tone === t.value}
              onClick={() => setTone(t.value)}
              className={`h-8 rounded-md text-[12.5px] font-medium ${tone === t.value ? "bg-surface shadow-sm" : "text-muted hover:text-foreground"}`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <p className="text-muted mt-1.5 text-[12px]">
          Like this: &ldquo;
          {who && tone !== "calm" ? example.replace(/^Bro, /, `${who}, `) : example}&rdquo;
          {(tone === "mentor" || tone === "buddy") &&
            " Plus a quote from top traders and mindset voices."}
        </p>
      </div>
      {(tone === "mentor" || tone === "buddy") && (
        <div>
          <p className="text-[13px] font-medium">Your own quotes</p>
          <p className="text-muted text-[12px]">
            One per line, like: Plan the trade, trade the plan - Your mentor
          </p>
          <textarea
            value={quotes}
            onChange={(e) => setQuotes(e.target.value.slice(0, 3000))}
            rows={3}
            aria-label="Your own quotes"
            className="border-border bg-surface mt-1.5 w-full rounded-md border px-2.5 py-1.5 text-[12.5px]"
          />
        </div>
      )}
    </div>
  );
}

/** Your own currency next to dollars: picked from your device, or one you choose. */
function CurrencyRow() {
  const [pref, setPref] = useCurrencyPref();
  const shown = useLocalCurrency();
  const fmt = useLocalMoney();
  const guessed = CURRENCIES.find((c) => c.code === shown)?.name;
  return (
    <Row
      label="Show amounts in your currency too"
      hint={
        shown && fmt
          ? `Trading stays in US dollars, like real brokers. Next to them: ${guessed} ($500 ≈ ${fmt(500)}).`
          : "Trading stays in US dollars, like real brokers. Pick your currency to see amounts in it too."
      }
    >
      <select
        value={pref}
        onChange={(e) => setPref(e.target.value)}
        aria-label="Your currency"
        className="border-border bg-surface h-8 max-w-48 rounded-md border px-2 text-[12.5px]"
      >
        <option value="auto">
          From my device{pref === "auto" && guessed ? ` (${guessed})` : ""}
        </option>
        <option value="off">Dollars only</option>
        {CURRENCIES.map((c) => (
          <option key={c.code} value={c.code}>
            {c.name} ({c.code})
          </option>
        ))}
      </select>
    </Row>
  );
}
